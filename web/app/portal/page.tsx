import Link from "next/link";
import { ExternalLink, FileSignature, LifeBuoy, Receipt } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { pageRequireClient } from "@/lib/auth-guards";
import { formatBRL } from "@/lib/utils/format";
import { formatDateDisplay } from "@/lib/utils/date";
import { BILLING_CYCLE_LABEL, INVOICE_STATUS_LABEL, INVOICE_STATUS_TONE, PROJECT_STATUS_LABEL, PROJECT_STATUS_TONE } from "@/lib/labels";
import { CodeTag, EmptyState, KpiCard, Section } from "@/app/_components/shared/ui-bits";
import { StatusBadge } from "@/app/_components/shared/status-badge";
import { PayButton } from "./_components/pay-button";

export default async function PortalHomePage() {
  const client = await pageRequireClient();
  const companyId = client.companyId;

  const [projects, openInvoices, pendingDocs, openTickets] = await Promise.all([
    prisma.project.findMany({ where: { companyId, status: { not: "CANCELLED" } }, orderBy: { name: "asc" } }),
    prisma.invoice.findMany({ where: { companyId, status: { in: ["PENDING", "OVERDUE"] } }, orderBy: { dueDate: "asc" } }),
    prisma.document.count({ where: { companyId, status: "PENDING_SIGNATURE" } }),
    prisma.ticket.count({ where: { companyId, status: { in: ["OPEN", "IN_PROGRESS", "WAITING_CLIENT"] } } }),
  ]);
  const openTotal = openInvoices.reduce((sum, invoice) => sum + Number(invoice.amount), 0);

  return (
    <>
      <div>
        <h1 className="font-heading text-2xl font-bold">Olá, {client.name.split(" ")[0]}!</h1>
        <p className="text-sm text-muted-foreground">{client.companyName}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Link href="/portal/faturas"><KpiCard label="Em aberto" value={formatBRL(openTotal)} hint={`${openInvoices.length} fatura(s)`} icon={Receipt} tone={openInvoices.some((invoice) => invoice.status === "OVERDUE") ? "destructive" : "default"} /></Link>
        <Link href="/portal/contratos"><KpiCard label="Para assinar" value={pendingDocs} icon={FileSignature} tone={pendingDocs ? "warning" : "default"} /></Link>
        <Link href="/portal/chamados"><KpiCard label="Chamados em aberto" value={openTickets} icon={LifeBuoy} /></Link>
      </div>

      <Section title="Seus projetos">
        {projects.length === 0 ? <EmptyState title="Nenhum projeto ativo" /> : (
          <div className="grid gap-3 md:grid-cols-2">
            {projects.map((project) => (
              <div key={project.id} className="rounded-xl border border-border p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium">{project.name}</p>
                  <StatusBadge value={project.status} labels={PROJECT_STATUS_LABEL} tones={PROJECT_STATUS_TONE} />
                </div>
                {project.url && (
                  <a href={project.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-sm text-primary hover:underline">
                    {project.url} <ExternalLink className="size-3.5" />
                  </a>
                )}
                <p className="mt-2 text-xs text-muted-foreground">
                  {formatBRL(project.amount)} · {BILLING_CYCLE_LABEL[project.billingCycle]}
                  {project.nextDueDate && ` · próximo vencimento ${formatDateDisplay(project.nextDueDate)}`}
                </p>
                <Link href={`/portal/chamados/novo?projeto=${project.id}`} className="mt-3 inline-block text-xs font-medium text-primary hover:underline">
                  Solicitar alteração →
                </Link>
              </div>
            ))}
          </div>
        )}
      </Section>

      {openInvoices.length > 0 && (
        <Section title="Faturas em aberto">
          <div className="divide-y divide-border">
            {openInvoices.map((invoice) => (
              <div key={invoice.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="flex items-center gap-2 font-medium"><CodeTag code={invoice.code} /> {invoice.description}</p>
                  <p className="text-xs text-muted-foreground">Vencimento {formatDateDisplay(invoice.dueDate)}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-semibold">{formatBRL(invoice.amount)}</span>
                  <StatusBadge value={invoice.status} labels={INVOICE_STATUS_LABEL} tones={INVOICE_STATUS_TONE} />
                  <PayButton invoiceId={invoice.id} />
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}
    </>
  );
}
