import "server-only";
import { BillingCycle, CompanyStatus, InvoiceStatus, ProjectStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { billingReminderDays, env } from "@/lib/env";
import { addDays, addMonthsKeepingDay, diffInDays, formatDateDisplay, todayUtcNoon } from "@/lib/utils/date";
import { BILLING_CYCLE_LABEL, BILLING_CYCLE_MONTHS } from "@/lib/labels";
import { createInvoiceRecord, paymentService, refreshCompanyFinancialStatus } from "@/lib/services/payment/service";
import { sendInvoiceReminder, sendProjectSuspended } from "@/lib/whatsapp/messages";
import { notifyAdmin } from "@/lib/whatsapp/client";
import { buildMessage, header } from "@/lib/whatsapp/format";
import { getErrorMessage } from "@/lib/utils/errors";

/**
 * 1) Gera as faturas recorrentes dos projetos ativos com antecedência
 *    (BILLING_GENERATE_DAYS_BEFORE). Idempotente: @@unique([projectId, dueDate]).
 */
export function cycleKeyFor(projectId: string, dueDate: Date) {
  return `${projectId}:${dueDate.toISOString().slice(0, 10)}`;
}

/**
 * Cancela uma fatura em aberto. Com replace=true, cria na hora uma substituta para a MESMA data
 * (com o valor/descrição atuais do projeto) e envia ao cliente.
 */
export async function cancelInvoice(invoiceId: string, options: { replace?: boolean } = {}) {
  const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId }, include: { project: true } });
  if (!invoice) throw new Error("Fatura não encontrada.");
  if (invoice.status === InvoiceStatus.PAID) throw new Error("Faturas pagas não podem ser canceladas.");
  if (invoice.status === InvoiceStatus.CANCELLED) throw new Error("Esta fatura já está cancelada.");

  // Libera a chave do ciclo para permitir uma nova fatura nesta data
  await prisma.invoice.update({ where: { id: invoiceId }, data: { status: InvoiceStatus.CANCELLED, cycleKey: null } });

  let replacement: { id: string; code: string; whatsapp: number; email: number; linkError: string | null } | null = null;
  if (options.replace) {
    const project = invoice.project;
    const created = await createInvoiceRecord({
      companyId: invoice.companyId,
      projectId: invoice.projectId,
      description:
        project && project.billingCycle !== BillingCycle.ONE_TIME && invoice.cycleKey
          ? `${project.name} — ${BILLING_CYCLE_LABEL[project.billingCycle]} (venc. ${formatDateDisplay(invoice.dueDate)})`
          : invoice.description,
      amount: project && invoice.cycleKey ? Number(project.amount) : Number(invoice.amount),
      dueDate: invoice.dueDate,
      notes: invoice.notes ?? undefined,
      cycleKey: invoice.cycleKey,
    });
    if (invoice.dueDate < todayUtcNoon()) {
      await prisma.invoice.update({ where: { id: created.id }, data: { status: InvoiceStatus.OVERDUE } });
    }
    const sent = await notifyInvoice(created.id, { isNew: true });
    replacement = { id: created.id, code: created.code, whatsapp: sent.whatsapp, email: sent.email, linkError: sent.linkError };
  }

  await refreshCompanyFinancialStatus(invoice.companyId);
  return { companyId: invoice.companyId, replacement };
}

/**
 * Gera a fatura do vencimento atual do projeto (nextDueDate) e avança para o próximo ciclo.
 * Idempotente: se a fatura daquela data já existe, só avança.
 */
export async function generateNextInvoice(projectId: string): Promise<{ invoiceId: string | null; nextDueDate: Date | null }> {
  const project = await prisma.project.findUniqueOrThrow({ where: { id: projectId } });
  const dueDate = project.nextDueDate;
  if (!dueDate || (project.endDate && dueDate > project.endDate)) return { invoiceId: null, nextDueDate: dueDate };

  // Fatura cancelada não conta: a data fica livre para uma nova cobrança
  const existing = await prisma.invoice.findFirst({
    where: { projectId: project.id, dueDate, status: { not: InvoiceStatus.CANCELLED } },
    select: { id: true },
  });
  let invoiceId = existing?.id ?? null;
  if (!existing) {
    const invoice = await createInvoiceRecord({
      companyId: project.companyId,
      projectId: project.id,
      description:
        project.billingCycle === BillingCycle.ONE_TIME
          ? project.name
          : `${project.name} — ${BILLING_CYCLE_LABEL[project.billingCycle]} (venc. ${formatDateDisplay(dueDate)})`,
      amount: Number(project.amount),
      dueDate,
      cycleKey: cycleKeyFor(project.id, dueDate),
    });
    invoiceId = invoice.id;
    if (dueDate < todayUtcNoon()) {
      await prisma.invoice.update({ where: { id: invoice.id }, data: { status: InvoiceStatus.OVERDUE } });
    }
  }

  // Depois da primeira, as próximas seguem o "dia de vencimento"
  const months = BILLING_CYCLE_MONTHS[project.billingCycle];
  const nextDueDate = months === 0 ? null : addMonthsKeepingDay(dueDate, months, project.dueDay);
  await prisma.project.update({ where: { id: project.id }, data: { nextDueDate } });
  return { invoiceId: existing ? null : invoiceId, nextDueDate };
}

export async function generateRecurringInvoices() {
  const today = todayUtcNoon();
  const horizon = addDays(today, env().BILLING_GENERATE_DAYS_BEFORE);
  const projects = await prisma.project.findMany({
    where: {
      status: ProjectStatus.ACTIVE,
      nextDueDate: { not: null, lte: horizon },
      company: { status: { not: CompanyStatus.INACTIVE } },
    },
  });

  let created = 0;
  const errors: string[] = [];
  for (const project of projects) {
    try {
      // Laço de segurança: recupera ciclos que ficaram para trás (máx. 12)
      let dueDate: Date | null = project.nextDueDate;
      for (let guard = 0; guard < 12 && dueDate && dueDate <= horizon; guard++) {
        if (project.endDate && dueDate > project.endDate) break;
        const result = await generateNextInvoice(project.id);
        if (result.invoiceId) created++;
        dueDate = result.nextDueDate;
      }
    } catch (error) {
      errors.push(`${project.code}: ${getErrorMessage(error)}`);
    }
  }
  return { created, errors };
}

/** 2) Faturas pendentes com vencimento passado viram OVERDUE */
export async function markOverdueInvoices() {
  const today = todayUtcNoon();
  const overdue = await prisma.invoice.findMany({
    where: { status: InvoiceStatus.PENDING, dueDate: { lt: today } },
    select: { id: true, companyId: true },
  });
  if (overdue.length > 0) {
    await prisma.invoice.updateMany({
      where: { id: { in: overdue.map((invoice) => invoice.id) } },
      data: { status: InvoiceStatus.OVERDUE },
    });
    for (const companyId of new Set(overdue.map((invoice) => invoice.companyId))) {
      await refreshCompanyFinancialStatus(companyId);
    }
  }
  return { marked: overdue.length };
}

/**
 * Gera o link da InfinitePay (se ainda não existir) e envia a cobrança ao cliente
 * por WhatsApp + e-mail. Registra o estágio para não repetir o mesmo aviso.
 */
export async function notifyInvoice(invoiceId: string, options: { isNew?: boolean; stage?: string } = {}) {
  const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId }, select: { dueDate: true, code: true } });
  if (!invoice) throw new Error("Fatura não encontrada.");

  let checkoutUrl: string | null = null;
  let linkError: string | null = null;
  try {
    checkoutUrl = await paymentService.getCheckoutLink(invoiceId);
  } catch (error) {
    // Sem link (ex.: InfinitePay não configurada): ainda avisa, apontando para a Área do Cliente
    linkError = getErrorMessage(error);
  }

  const sent = await sendInvoiceReminder(invoiceId, diffInDays(invoice.dueDate, todayUtcNoon()), checkoutUrl, {
    isNew: options.isNew,
  });
  const delivered = sent.whatsapp + sent.email > 0;
  await prisma.invoice.update({
    where: { id: invoiceId },
    data: {
      // Sem entrega, o estágio não é gravado: a rotina tenta de novo no dia seguinte
      ...(delivered ? { lastReminderStage: options.stage ?? (options.isNew ? "NEW" : "MANUAL") } : {}),
      lastReminderAt: new Date(),
    },
  });
  return { ...sent, checkoutUrl, linkError };
}

/**
 * 3) Cobrança automática ao cliente:
 *    a) toda fatura em aberto que ainda não foi enviada → "Nova fatura" com o link de pagamento;
 *    b) régua (BILLING_REMINDER_DAYS, ex.: -3,0,1,5) → um aviso por estágio, no máximo 1 por dia.
 */
export async function sendBillingReminders() {
  const today = todayUtcNoon();
  const oneDayAgo = new Date(Date.now() - 20 * 3_600_000);
  const baseWhere = {
    status: { in: [InvoiceStatus.PENDING, InvoiceStatus.OVERDUE] },
    amount: { gt: 0 },
    company: { status: { not: CompanyStatus.INACTIVE } },
  };
  let delivered = 0;
  let emailed = 0;
  let sentNew = 0;
  const errors: string[] = [];

  const handle = async (invoice: { id: string; code: string }, options: { isNew?: boolean; stage: string }) => {
    try {
      const result = await notifyInvoice(invoice.id, options);
      delivered += result.whatsapp;
      emailed += result.email;
      if (result.linkError) errors.push(`${invoice.code}: sem link InfinitePay (${result.linkError})`);
      if (result.whatsapp === 0 && result.email === 0) errors.push(`${invoice.code}: nenhum WhatsApp/e-mail do cliente recebeu`);
    } catch (error) {
      errors.push(`${invoice.code}: ${getErrorMessage(error)}`);
    }
  };

  // a) Faturas nunca entregues (inclui as que falharam ontem)
  const fresh = await prisma.invoice.findMany({
    where: { ...baseWhere, lastReminderStage: null, OR: [{ lastReminderAt: null }, { lastReminderAt: { lt: oneDayAgo } }] },
    select: { id: true, code: true },
    orderBy: { dueDate: "asc" },
  });
  for (const invoice of fresh) {
    await handle(invoice, { isNew: true, stage: "NEW" });
    sentNew++;
  }

  // b) Régua de lembretes
  for (const offset of billingReminderDays()) {
    const dueDate = addDays(today, -offset); // offset -3 => vence daqui a 3 dias
    const stage = offset === 0 ? "D0" : offset < 0 ? `D${offset}` : `D+${offset}`;
    const invoices = await prisma.invoice.findMany({
      where: {
        ...baseWhere,
        dueDate,
        NOT: { lastReminderStage: stage },
        OR: [{ lastReminderAt: null }, { lastReminderAt: { lt: oneDayAgo } }],
      },
      select: { id: true, code: true },
    });
    for (const invoice of invoices) await handle(invoice, { stage });
  }
  return { delivered, emailed, sentNew, errors };
}

/** 4) Suspende projetos de clientes com fatura vencida há mais de BILLING_SUSPEND_AFTER_DAYS */
export async function suspendOverdueProjects() {
  const limitDate = addDays(todayUtcNoon(), -env().BILLING_SUSPEND_AFTER_DAYS);
  const companies = await prisma.company.findMany({
    where: {
      status: { in: [CompanyStatus.ACTIVE, CompanyStatus.OVERDUE] },
      invoices: { some: { status: InvoiceStatus.OVERDUE, dueDate: { lt: limitDate } } },
    },
    include: {
      projects: { where: { status: ProjectStatus.ACTIVE }, select: { id: true, name: true } },
      invoices: { where: { status: InvoiceStatus.OVERDUE }, select: { amount: true } },
    },
  });

  let suspended = 0;
  for (const company of companies) {
    await prisma.$transaction([
      prisma.company.update({ where: { id: company.id }, data: { status: CompanyStatus.SUSPENDED } }),
      prisma.project.updateMany({
        where: { companyId: company.id, status: ProjectStatus.ACTIVE },
        data: { status: ProjectStatus.SUSPENDED },
      }),
    ]);
    const total = company.invoices.reduce((sum, invoice) => sum + Number(invoice.amount), 0);
    if (company.projects.length > 0) {
      await sendProjectSuspended(company.id, company.projects.map((project) => project.name), total);
    }
    suspended++;
  }
  if (suspended > 0) {
    await notifyAdmin(
      buildMessage(header("⛔", "Suspensões automáticas"), companies.map((company) => `• ${company.name}`)),
    );
  }
  return { suspended };
}

/** 5) Alerta de contratos (projetos) vencendo — envia uma vez por dia no resumo */
export async function contractsEndingSoon() {
  const today = todayUtcNoon();
  const limit = addDays(today, env().CONTRACT_RENEWAL_ALERT_DAYS);
  const projects = await prisma.project.findMany({
    where: { status: ProjectStatus.ACTIVE, endDate: { gte: today, lte: limit } },
    include: { company: { select: { name: true } } },
    orderBy: { endDate: "asc" },
  });
  return projects.map((project) => ({
    name: project.name,
    company: project.company.name,
    daysLeft: diffInDays(today, project.endDate!),
  }));
}
