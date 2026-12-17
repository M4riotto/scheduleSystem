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
      let dueDate = project.nextDueDate!;
      // Laço de segurança: recupera ciclos que ficaram para trás (máx. 12)
      for (let guard = 0; guard < 12 && dueDate <= horizon; guard++) {
        if (project.endDate && dueDate > project.endDate) break;

        const exists = await prisma.invoice.findUnique({
          where: { projectId_dueDate: { projectId: project.id, dueDate } },
          select: { id: true },
        });
        if (!exists) {
          const cycleLabel = BILLING_CYCLE_LABEL[project.billingCycle];
          await createInvoiceRecord({
            companyId: project.companyId,
            projectId: project.id,
            description:
              project.billingCycle === BillingCycle.ONE_TIME
                ? project.name
                : `${project.name} — ${cycleLabel} (venc. ${formatDateDisplay(dueDate)})`,
            amount: Number(project.amount),
            dueDate,
          });
          created++;
        }

        const months = BILLING_CYCLE_MONTHS[project.billingCycle];
        const nextDue = months === 0 ? null : addMonthsKeepingDay(dueDate, months, project.dueDay);
        await prisma.project.update({ where: { id: project.id }, data: { nextDueDate: nextDue } });
        if (!nextDue) break;
        dueDate = nextDue;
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

/** 3) Régua de cobrança (BILLING_REMINDER_DAYS, ex.: -3,0,1,5). Um envio por estágio. */
export async function sendBillingReminders() {
  const today = todayUtcNoon();
  const days = billingReminderDays();
  let delivered = 0;
  const errors: string[] = [];

  for (const offset of days) {
    const dueDate = addDays(today, -offset); // offset -3 => vence daqui a 3 dias
    const stage = offset === 0 ? "D0" : offset < 0 ? `D${offset}` : `D+${offset}`;
    const invoices = await prisma.invoice.findMany({
      where: {
        status: { in: [InvoiceStatus.PENDING, InvoiceStatus.OVERDUE] },
        amount: { gt: 0 },
        dueDate,
        NOT: { lastReminderStage: stage },
        company: { status: { not: CompanyStatus.INACTIVE } },
      },
      select: { id: true, code: true },
    });

    for (const invoice of invoices) {
      try {
        const checkoutUrl = await paymentService.getCheckoutLinkOrNull(invoice.id);
        const sent = await sendInvoiceReminder(invoice.id, offset, checkoutUrl);
        await prisma.invoice.update({
          where: { id: invoice.id },
          data: { lastReminderStage: stage, lastReminderAt: new Date() },
        });
        delivered += sent;
      } catch (error) {
        errors.push(`${invoice.code}: ${getErrorMessage(error)}`);
      }
    }
  }
  return { delivered, errors };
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
