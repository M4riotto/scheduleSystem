import Link from "next/link";
import { Activity, AlertTriangle, CircleDollarSign, LifeBuoy, Receipt, TrendingUp } from "lucide-react";
import { InvoiceStatus, MonitorState, ProjectStatus, TicketStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { pageRequireAdmin } from "@/lib/auth-guards";
import { formatBRL, relativeHours } from "@/lib/utils/format";
import { addDays, formatDateDisplay, todayUtcNoon } from "@/lib/utils/date";
import { BILLING_CYCLE_MONTHS, INVOICE_STATUS_LABEL, INVOICE_STATUS_TONE, TICKET_PRIORITY_LABEL, TICKET_PRIORITY_TONE } from "@/lib/labels";
import { CodeTag, EmptyState, KpiCard, PageHeading, Section } from "@/app/_components/shared/ui-bits";
import { StatusBadge } from "@/app/_components/shared/status-badge";
import { RevenueChart } from "./revenue-chart";

export const metadata = { title: "Painel" };

export default async function DashboardPage() {
  await pageRequireAdmin();
  const today = todayUtcNoon();
  const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  const sixMonthsAgo = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 5, 1));

  const [activeProjects, receivedMonth, openAmount, overdueAmount, openTickets, lateTickets, downProjects, upcoming, recentTickets, paidLastMonths] =
    await Promise.all([
      prisma.project.findMany({ where: { status: ProjectStatus.ACTIVE }, select: { amount: true, billingCycle: true } }),
      prisma.invoice.aggregate({ where: { status: InvoiceStatus.PAID, paidDate: { gte: monthStart } }, _sum: { amount: true } }),
      prisma.invoice.aggregate({ where: { status: InvoiceStatus.PENDING }, _sum: { amount: true }, _count: true }),
      prisma.invoice.aggregate({ where: { status: InvoiceStatus.OVERDUE }, _sum: { amount: true }, _count: true }),
      prisma.ticket.count({ where: { status: { in: [TicketStatus.OPEN, TicketStatus.IN_PROGRESS, TicketStatus.WAITING_CLIENT] } } }),
      prisma.ticket.count({ where: { firstResponseAt: null, status: TicketStatus.OPEN, slaDueAt: { lt: new Date() } } }),
      prisma.project.findMany({
        where: { monitorEnabled: true, monitorState: MonitorState.DOWN },
        select: { id: true, name: true, url: true, monitorDownSince: true, company: { select: { name: true } } },
      }),
      prisma.invoice.findMany({
        where: { status: { in: [InvoiceStatus.PENDING, InvoiceStatus.OVERDUE] }, dueDate: { lte: addDays(today, 7) } },
        include: { company: { select: { name: true } } },
        orderBy: { dueDate: "asc" },
        take: 8,
      }),
      prisma.ticket.findMany({
        where: { status: { in: [TicketStatus.OPEN, TicketStatus.IN_PROGRESS] } },
        include: { company: { select: { name: true } } },
        orderBy: [{ firstResponseAt: { sort: "asc", nulls: "first" } }, { slaDueAt: "asc" }],
        take: 8,
      }),
      prisma.invoice.findMany({
        where: { status: InvoiceStatus.PAID, paidDate: { gte: sixMonthsAgo } },
        select: { amount: true, paidDate: true },
      }),
    ]);

  // Receita recorrente mensal (anuais/trimestrais divididos por mês; avulsos fora)
  const mrr = activeProjects.reduce((sum, project) => {
    const months = BILLING_CYCLE_MONTHS[project.billingCycle];
    return months === 0 ? sum : sum + Number(project.amount) / months;
  }, 0);

  const chartData = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 5 + index, 1));
    const key = `${date.getUTCFullYear()}-${date.getUTCMonth()}`;
    const total = paidLastMonths
      .filter((invoice) => invoice.paidDate && `${invoice.paidDate.getUTCFullYear()}-${invoice.paidDate.getUTCMonth()}` === key)
      .reduce((sum, invoice) => sum + Number(invoice.amount), 0);
    return { month: date.toLocaleDateString("pt-BR", { month: "short", timeZone: "UTC" }).replace(".", ""), total };
  });

  return (
    <>
      <PageHeading title="Painel" description="Visão geral de receita, cobranças, chamados e sites monitorados." />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <KpiCard label="Receita recorrente (mês)" value={formatBRL(mrr)} hint={`${activeProjects.length} projetos ativos`} icon={TrendingUp} />
        <KpiCard label="Recebido no mês" value={formatBRL(receivedMonth._sum.amount ?? 0)} icon={CircleDollarSign} tone="success" />
        <KpiCard label="A receber" value={formatBRL(openAmount._sum.amount ?? 0)} hint={`${openAmount._count} faturas`} icon={Receipt} />
        <KpiCard label="Em atraso" value={formatBRL(overdueAmount._sum.amount ?? 0)} hint={`${overdueAmount._count} faturas`} icon={AlertTriangle} tone={overdueAmount._count ? "destructive" : "default"} />
        <KpiCard label="Chamados abertos" value={openTickets} hint={lateTickets ? `${lateTickets} fora do prazo` : "Todos no prazo"} icon={LifeBuoy} tone={lateTickets ? "warning" : "default"} />
        <KpiCard label="Sites fora do ar" value={downProjects.length} icon={Activity} tone={downProjects.length ? "destructive" : "success"} />
      </div>

      {downProjects.length > 0 && (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4">
          <p className="mb-2 text-sm font-semibold text-destructive">Sites fora do ar agora</p>
          <ul className="space-y-1 text-sm">
            {downProjects.map((project) => (
              <li key={project.id}>
                <strong>{project.company.name}</strong> — {project.name}{" "}
                <span className="text-muted-foreground">({project.url}) · caiu {project.monitorDownSince ? relativeHours(project.monitorDownSince) : ""}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <Section title="Recebimentos (6 meses)" className="xl:col-span-2">
          <RevenueChart data={chartData} />
        </Section>

        <Section title="Chamados na fila" action={<Link href="/chamados" className="text-xs text-primary hover:underline">Ver todos</Link>}>
          {recentTickets.length === 0 ? (
            <EmptyState title="Nenhum chamado em aberto" />
          ) : (
            <ul className="space-y-3">
              {recentTickets.map((ticket) => {
                const late = !ticket.firstResponseAt && ticket.slaDueAt < new Date();
                return (
                  <li key={ticket.id}>
                    <Link href={`/chamados/${ticket.id}`} className="block rounded-xl p-2 hover:bg-muted/50">
                      <div className="flex items-center gap-2">
                        <CodeTag code={ticket.code} />
                        <StatusBadge value={ticket.priority} labels={TICKET_PRIORITY_LABEL} tones={TICKET_PRIORITY_TONE} />
                      </div>
                      <p className="mt-1 truncate text-sm font-medium">{ticket.title}</p>
                      <p className={`text-xs ${late ? "text-destructive" : "text-muted-foreground"}`}>
                        {ticket.company.name} ·{" "}
                        {ticket.firstResponseAt ? "respondido" : late ? `prazo estourado ${relativeHours(ticket.slaDueAt)}` : `responder ${relativeHours(ticket.slaDueAt)}`}
                      </p>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      </div>

      <Section title="Faturas vencendo nos próximos 7 dias (e vencidas)" action={<Link href="/faturas" className="text-xs text-primary hover:underline">Ver faturas</Link>}>
        {upcoming.length === 0 ? (
          <EmptyState title="Nada vencendo nos próximos dias" />
        ) : (
          <div className="divide-y divide-border">
            {upcoming.map((invoice) => (
              <div key={invoice.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <div className="flex items-center gap-2">
                  <CodeTag code={invoice.code} />
                  <span className="font-medium">{invoice.company.name}</span>
                  <span className="hidden text-muted-foreground md:inline">{invoice.description}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-muted-foreground">{formatDateDisplay(invoice.dueDate)}</span>
                  <span className="font-semibold">{formatBRL(invoice.amount)}</span>
                  <StatusBadge value={invoice.status} labels={INVOICE_STATUS_LABEL} tones={INVOICE_STATUS_TONE} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>
    </>
  );
}
