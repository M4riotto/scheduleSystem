import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getErrorMessage } from "@/lib/utils/errors";
import {
  contractsEndingSoon,
  generateRecurringInvoices,
  markOverdueInvoices,
  sendBillingReminders,
  suspendOverdueProjects,
} from "@/lib/services/billing/service";
import { cleanupOldChecks, runMonitorChecks } from "@/lib/services/monitor/service";
import { checkSlaAlerts } from "@/lib/services/tickets/service";
import { notifyAdmin } from "@/lib/whatsapp/client";
import { buildMessage, header } from "@/lib/whatsapp/format";
import { formatBRL } from "@/lib/utils/format";
import { InvoiceStatus, TicketStatus } from "@prisma/client";
import { todayUtcNoon } from "@/lib/utils/date";

export type CronJobName = "daily" | "monitor" | "sla";
export const CRON_JOBS: CronJobName[] = ["daily", "monitor", "sla"];

const runningJobs = new Set<CronJobName>();

/** Envolve a execução: evita rodar o mesmo job em paralelo e grava o histórico */
async function track(job: CronJobName, handler: () => Promise<Record<string, unknown>>, force = false) {
  if (runningJobs.has(job)) return { success: false, skipped: "Job já em execução nesta instância" };

  // Evita execução dupla entre instâncias (ex.: cron interno + dispatcher ligados ao mesmo tempo)
  if (!force) {
    const windowMinutes = job === "daily" ? 30 : 3;
    const recent = await prisma.cronRun.findFirst({
      where: { job, startedAt: { gte: new Date(Date.now() - windowMinutes * 60_000) } },
      select: { id: true },
    });
    if (recent) return { success: false, skipped: `Já executado nos últimos ${windowMinutes} min` };
  }

  runningJobs.add(job);
  const run = await prisma.cronRun.create({ data: { job, success: false } });
  try {
    const summary = await handler();
    await prisma.cronRun.update({
      where: { id: run.id },
      data: { success: true, summary: summary as Prisma.InputJsonObject, finishedAt: new Date() },
    });
    return { success: true, ...summary };
  } catch (error) {
    const message = getErrorMessage(error);
    console.error(`[cron:${job}]`, error);
    await prisma.cronRun.update({
      where: { id: run.id },
      data: { success: false, summary: { error: message }, finishedAt: new Date() },
    });
    return { success: false, error: message };
  } finally {
    runningJobs.delete(job);
  }
}

/** Rotina da manhã: faturas, régua de cobrança, suspensões e resumo para o admin */
export function runDailyJob(force = false) {
  return track("daily", async () => {
    const generated = await generateRecurringInvoices();
    const overdue = await markOverdueInvoices();
    const reminders = await sendBillingReminders();
    const suspended = await suspendOverdueProjects();
    const renewals = await contractsEndingSoon();
    const cleanup = await cleanupOldChecks();

    // Resumo do dia no WhatsApp do admin
    const today = todayUtcNoon();
    const [dueToday, overdueTotal, openTickets] = await Promise.all([
      prisma.invoice.aggregate({ where: { status: InvoiceStatus.PENDING, dueDate: today }, _sum: { amount: true }, _count: true }),
      prisma.invoice.aggregate({ where: { status: InvoiceStatus.OVERDUE }, _sum: { amount: true }, _count: true }),
      prisma.ticket.count({ where: { status: { in: [TicketStatus.OPEN, TicketStatus.IN_PROGRESS] } } }),
    ]);
    await notifyAdmin(
      buildMessage(
        header("☀️", "Resumo do dia"),
        [
          `💳 Vencem hoje: *${dueToday._count}* (${formatBRL(dueToday._sum.amount ?? 0)})`,
          `⚠️ Em atraso: *${overdueTotal._count}* (${formatBRL(overdueTotal._sum.amount ?? 0)})`,
          `🧾 Faturas geradas: *${generated.created}*`,
          `📤 Cobranças aos clientes: *${reminders.delivered}* WhatsApp · *${reminders.emailed}* e-mail (${reminders.sentNew} novas)`,
          `🎫 Chamados em aberto: *${openTickets}*`,
          suspended.suspended > 0 && `⛔ Clientes suspensos hoje: *${suspended.suspended}*`,
        ],
        reminders.errors.length > 0 && ["❗ *Falhas na cobrança:*", ...reminders.errors.slice(0, 5).map((error) => `• ${error}`)],
        renewals.length > 0 && [
          "📄 *Contratos vencendo:*",
          ...renewals.map((item) => `• ${item.company} — ${item.name} (${item.daysLeft} dias)`),
        ],
      ),
    ).catch(() => {});

    return {
      invoicesGenerated: generated.created,
      invoicesMarkedOverdue: overdue.marked,
      remindersDelivered: reminders.delivered,
      remindersEmailed: reminders.emailed,
      newInvoicesSent: reminders.sentNew,
      companiesSuspended: suspended.suspended,
      renewalsSoon: renewals.length,
      monitorChecksDeleted: cleanup.deleted,
      errors: [...generated.errors, ...reminders.errors].slice(0, 20),
    };
  }, force);
}

export function runMonitorJob(force = false) {
  return track("monitor", async () => runMonitorChecks(), force);
}

export function runSlaJob(force = false) {
  return track("sla", async () => checkSlaAlerts(), force);
}

export function runJob(job: CronJobName, force = false) {
  if (job === "daily") return runDailyJob(force);
  if (job === "monitor") return runMonitorJob(force);
  return runSlaJob(force);
}
