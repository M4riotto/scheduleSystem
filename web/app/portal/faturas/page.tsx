import { prisma } from "@/lib/prisma";
import { pageRequireClient } from "@/lib/auth-guards";
import { formatBRL } from "@/lib/utils/format";
import { formatDateDisplay } from "@/lib/utils/date";
import { INVOICE_STATUS_LABEL, INVOICE_STATUS_TONE, PAYMENT_METHOD_LABEL } from "@/lib/labels";
import { CodeTag, EmptyState, PageHeading } from "@/app/_components/shared/ui-bits";
import { StatusBadge } from "@/app/_components/shared/status-badge";
import { PayButton } from "../_components/pay-button";

export const metadata = { title: "Faturas" };

export default async function PortalInvoicesPage() {
  const client = await pageRequireClient();
  const invoices = await prisma.invoice.findMany({
    where: { companyId: client.companyId, status: { not: "CANCELLED" } },
    include: { project: { select: { name: true } } },
    orderBy: { dueDate: "desc" },
    take: 100,
  });

  return (
    <>
      <PageHeading title="Faturas" description="Pague por Pix ou cartão. A confirmação é automática e chega no seu WhatsApp." />
      {invoices.length === 0 ? <EmptyState title="Nenhuma fatura ainda" /> : (
        <div className="divide-y divide-border rounded-2xl border border-border bg-card">
          {invoices.map((invoice) => (
            <div key={invoice.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
              <div>
                <p className="flex items-center gap-2 font-medium"><CodeTag code={invoice.code} /> {invoice.description}</p>
                <p className="text-xs text-muted-foreground">
                  {invoice.project?.name ? `${invoice.project.name} · ` : ""}Vencimento {formatDateDisplay(invoice.dueDate)}
                  {invoice.paidDate && ` · Pago em ${formatDateDisplay(invoice.paidDate)}${invoice.method ? ` (${PAYMENT_METHOD_LABEL[invoice.method]})` : ""}`}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-semibold">{formatBRL(invoice.amount)}</span>
                <StatusBadge value={invoice.status} labels={INVOICE_STATUS_LABEL} tones={INVOICE_STATUS_TONE} />
                {(invoice.status === "PENDING" || invoice.status === "OVERDUE") && <PayButton invoiceId={invoice.id} />}
                {invoice.status === "PAID" && invoice.receiptUrl?.startsWith("https://") && (
                  <a href={invoice.receiptUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline">Comprovante</a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
