import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { pageRequireAdmin } from "@/lib/auth-guards";
import { getCompanyOptions } from "@/lib/queries";
import { COMPANY_STATUS_LABEL, COMPANY_STATUS_TONE } from "@/lib/labels";
import { formatBRL, formatDocument } from "@/lib/utils/format";
import { formatPhoneDisplay } from "@/lib/utils/masks";
import { PageHeading, Section, EmptyState } from "@/app/_components/shared/ui-bits";
import { StatusBadge } from "@/app/_components/shared/status-badge";
import { Badge } from "@/app/_components/ui/badge";
import { NewButton } from "../../_components/new-button";
import { DocumentsTable, InvoicesTable, ProjectsTable, TicketsTable } from "../../_components/tables";
import { ContactActions } from "../../_components/rows/contact-actions";
import { CompanyHeaderActions, NewContactButton } from "./company-actions";

export const metadata = { title: "Cliente" };

export default async function CompanyDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await pageRequireAdmin();
  const { id } = await params;

  const company = await prisma.company.findUnique({
    where: { id },
    include: {
      contacts: { orderBy: [{ isPrimary: "desc" }, { name: "asc" }] },
      projects: { include: { company: { select: { id: true, name: true } } }, orderBy: { name: "asc" } },
      invoices: {
        include: { company: { select: { id: true, name: true } }, project: { select: { name: true } } },
        orderBy: { dueDate: "desc" },
        take: 50,
      },
      documents: {
        include: {
          company: { select: { id: true, name: true } },
          project: { select: { name: true } },
          signature: { select: { signerName: true, signedAt: true, ip: true, otpVerified: true } },
        },
        orderBy: { createdAt: "desc" },
      },
      tickets: {
        include: { company: { select: { id: true, name: true } }, project: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        take: 30,
      },
    },
  });
  if (!company) notFound();

  const companies = await getCompanyOptions();
  const openTotal = company.invoices
    .filter((invoice) => invoice.status === "PENDING" || invoice.status === "OVERDUE")
    .reduce((sum, invoice) => sum + Number(invoice.amount), 0);

  return (
    <>
      <PageHeading
        title={company.name}
        description={[company.tradeName, formatDocument(company.document), company.email, formatPhoneDisplay(company.phone)].filter(Boolean).join(" · ")}
        actions={
          <CompanyHeaderActions
            company={{
              id: company.id,
              name: company.name,
              tradeName: company.tradeName ?? "",
              document: company.document ?? "",
              email: company.email ?? "",
              phone: formatPhoneDisplay(company.phone),
              address: company.address ?? "",
              notes: company.notes ?? "",
              status: company.status,
            }}
          />
        }
      />

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <StatusBadge value={company.status} labels={COMPANY_STATUS_LABEL} tones={COMPANY_STATUS_TONE} />
        <span className="text-muted-foreground">Em aberto: <strong className="text-foreground">{formatBRL(openTotal)}</strong></span>
        {company.address && <span className="text-muted-foreground">{company.address}</span>}
      </div>
      {company.notes && <p className="whitespace-pre-line rounded-xl bg-muted/40 p-3 text-sm text-muted-foreground">{company.notes}</p>}

      <Section title={`Contatos (${company.contacts.length})`} action={<NewContactButton companyId={company.id} />}>
        {company.contacts.length === 0 ? (
          <EmptyState title="Nenhum contato" description="Adicione quem vai acessar a Área do Cliente e receber os avisos." />
        ) : (
          <div className="divide-y divide-border">
            {company.contacts.map((contact) => (
              <div key={contact.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {contact.name}
                    {contact.isPrimary && <Badge variant="secondary">Financeiro</Badge>}
                    {contact.userId ? <Badge variant="success">Acesso ativo</Badge> : <Badge variant="outline">Sem acesso</Badge>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {[contact.role, contact.email, formatPhoneDisplay(contact.phone)].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <ContactActions
                  hasAccess={Boolean(contact.userId)}
                  contact={{
                    id: contact.id,
                    companyId: company.id,
                    name: contact.name,
                    email: contact.email,
                    phone: formatPhoneDisplay(contact.phone),
                    cpf: contact.cpf ?? "",
                    role: contact.role ?? "",
                    isPrimary: contact.isPrimary,
                    receivesWhatsapp: contact.receivesWhatsapp,
                  }}
                />
              </div>
            ))}
          </div>
        )}
      </Section>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Projetos</h2>
          <NewButton kind="project" companies={companies} fixedCompanyId={company.id} variant="outline" />
        </div>
        <ProjectsTable projects={company.projects} companies={companies} showCompany={false} />
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Faturas</h2>
          <NewButton kind="invoice" companies={companies} fixedCompanyId={company.id} variant="outline" />
        </div>
        <InvoicesTable invoices={company.invoices} showCompany={false} />
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Contratos e documentos</h2>
          <NewButton kind="document" companies={companies} fixedCompanyId={company.id} variant="outline" />
        </div>
        <DocumentsTable documents={company.documents} showCompany={false} />
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Chamados</h2>
          <NewButton kind="ticket" companies={companies} fixedCompanyId={company.id} variant="outline" />
        </div>
        <TicketsTable tickets={company.tickets} showCompany={false} />
      </div>
    </>
  );
}
