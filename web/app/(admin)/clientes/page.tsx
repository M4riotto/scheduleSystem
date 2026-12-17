import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { pageRequireAdmin } from "@/lib/auth-guards";
import { COMPANY_STATUS_LABEL, COMPANY_STATUS_TONE } from "@/lib/labels";
import { formatDocument } from "@/lib/utils/format";
import { formatPhoneDisplay } from "@/lib/utils/masks";
import { EmptyState, PageHeading } from "@/app/_components/shared/ui-bits";
import { StatusBadge } from "@/app/_components/shared/status-badge";
import { NewButton } from "../_components/new-button";
import { ListFilter } from "../_components/list-filter";

export const metadata = { title: "Clientes" };

export default async function CompaniesPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  await pageRequireAdmin();
  const { q = "", status = "" } = await searchParams;
  const query = q.trim().slice(0, 80);

  const where: Prisma.CompanyWhereInput = {
    ...(status && status in COMPANY_STATUS_LABEL ? { status: status as keyof typeof COMPANY_STATUS_LABEL } : {}),
    ...(query
      ? {
          OR: [
            { name: { contains: query, mode: "insensitive" } },
            { tradeName: { contains: query, mode: "insensitive" } },
            { email: { contains: query, mode: "insensitive" } },
            { document: { contains: query.replace(/\D/g, "") || query } },
            { contacts: { some: { name: { contains: query, mode: "insensitive" } } } },
          ],
        }
      : {}),
  };

  const companies = await prisma.company.findMany({
    where,
    orderBy: { name: "asc" },
    take: 200,
    include: { _count: { select: { projects: true, contacts: true } }, invoices: { where: { status: "OVERDUE" }, select: { id: true } } },
  });

  return (
    <>
      <PageHeading title="Clientes" description="Empresas e pessoas atendidas. Um cadastro para vários projetos." actions={<NewButton kind="company" />} />
      <ListFilter placeholder="Buscar por nome, e-mail, CPF/CNPJ ou contato" statusOptions={COMPANY_STATUS_LABEL} />

      {companies.length === 0 ? (
        <EmptyState title="Nenhum cliente encontrado" description="Cadastre o primeiro cliente para começar." />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b border-border text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Cliente</th>
                <th className="px-4 py-3 font-medium">Documento</th>
                <th className="px-4 py-3 font-medium">Contato</th>
                <th className="px-4 py-3 font-medium">Projetos</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {companies.map((company) => (
                <tr key={company.id} className="hover:bg-muted/40">
                  <td className="px-4 py-3">
                    <Link href={`/clientes/${company.id}`} className="font-medium hover:underline">{company.name}</Link>
                    {company.tradeName && <p className="text-xs text-muted-foreground">{company.tradeName}</p>}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDocument(company.document) || "-"}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {company.email || "-"}
                    {company.phone && <p className="text-xs">{formatPhoneDisplay(company.phone)}</p>}
                  </td>
                  <td className="px-4 py-3">{company._count.projects}</td>
                  <td className="px-4 py-3">
                    <StatusBadge value={company.status} labels={COMPANY_STATUS_LABEL} tones={COMPANY_STATUS_TONE} />
                    {company.invoices.length > 0 && (
                      <p className="mt-1 text-xs text-destructive">{company.invoices.length} fatura(s) vencida(s)</p>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
