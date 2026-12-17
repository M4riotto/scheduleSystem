import type { InvoiceStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { pageRequireAdmin } from "@/lib/auth-guards";
import { getCompanyOptions } from "@/lib/queries";
import { INVOICE_STATUS_LABEL } from "@/lib/labels";
import { formatBRL } from "@/lib/utils/format";
import { PageHeading } from "@/app/_components/shared/ui-bits";
import { NewButton } from "../_components/new-button";
import { ListFilter } from "../_components/list-filter";
import { InvoicesTable } from "../_components/tables";

export const metadata = { title: "Faturas" };

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  await pageRequireAdmin();
  const { q = "", status = "" } = await searchParams;
  const query = q.trim().slice(0, 80);
  const where: Prisma.InvoiceWhereInput = {
    ...(status in INVOICE_STATUS_LABEL ? { status: status as InvoiceStatus } : {}),
    ...(query ? { OR: [
      { code: { contains: query.toUpperCase() } },
      { description: { contains: query, mode: "insensitive" } },
      { company: { name: { contains: query, mode: "insensitive" } } },
    ] } : {}),
  };
  const [invoices, totals, companies] = await Promise.all([
    prisma.invoice.findMany({
      where,
      include: { company: { select: { id: true, name: true } }, project: { select: { name: true } } },
      orderBy: { dueDate: "desc" },
      take: 300,
    }),
    prisma.invoice.groupBy({ by: ["status"], where, _sum: { amount: true } }),
    getCompanyOptions(),
  ]);
  const sumOf = (target: InvoiceStatus) => totals.find((row) => row.status === target)?._sum.amount ?? 0;

  return (
    <>
      <PageHeading title="Faturas" description="Geradas automaticamente pelos projetos ou criadas avulsas. Baixa automática pela InfinitePay."
        actions={<NewButton kind="invoice" companies={companies} />} />
      <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
        <span>Pendentes: <strong className="text-foreground">{formatBRL(sumOf("PENDING"))}</strong></span>
        <span>Vencidas: <strong className="text-destructive">{formatBRL(sumOf("OVERDUE"))}</strong></span>
        <span>Pagas: <strong className="text-success">{formatBRL(sumOf("PAID"))}</strong></span>
      </div>
      <ListFilter placeholder="Buscar por código FAT-…, descrição ou cliente" statusOptions={INVOICE_STATUS_LABEL} />
      <InvoicesTable invoices={invoices} />
    </>
  );
}
