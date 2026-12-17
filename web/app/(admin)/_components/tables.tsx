import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { formatBRL, formatDateTime, relativeHours } from "@/lib/utils/format";
import { formatDateDisplay, toDateInputValue } from "@/lib/utils/date";
import {
  BILLING_CYCLE_LABEL,
  DOCUMENT_STATUS_LABEL,
  DOCUMENT_STATUS_TONE,
  DOCUMENT_TYPE_LABEL,
  INVOICE_STATUS_LABEL,
  INVOICE_STATUS_TONE,
  PAYMENT_METHOD_LABEL,
  PROJECT_STATUS_LABEL,
  PROJECT_STATUS_TONE,
  TICKET_PRIORITY_LABEL,
  TICKET_PRIORITY_TONE,
  TICKET_STATUS_LABEL,
  TICKET_STATUS_TONE,
  TICKET_TYPE_LABEL,
} from "@/lib/labels";
import { CodeTag, EmptyState } from "@/app/_components/shared/ui-bits";
import { StatusBadge } from "@/app/_components/shared/status-badge";
import { InvoiceActions } from "./rows/invoice-actions";
import { DocumentActions } from "./rows/document-actions";
import { ProjectActions } from "./rows/project-actions";
import type { CompanyOption } from "./forms/types";
import { MonitorDot } from "./monitor-dot";

function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-card">
      <table className="w-full text-sm">
        <thead className="border-b border-border text-left text-xs text-muted-foreground">
          <tr>{head.map((title, index) => <th key={index} className="whitespace-nowrap px-4 py-3 font-medium">{title}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-border">{children}</tbody>
      </table>
    </div>
  );
}

// ---------- Faturas ----------
export type InvoiceRow = Prisma.InvoiceGetPayload<{ include: { company: { select: { id: true; name: true } }; project: { select: { name: true } } } }>;

export function InvoicesTable({ invoices, showCompany = true }: { invoices: InvoiceRow[]; showCompany?: boolean }) {
  if (invoices.length === 0) return <EmptyState title="Nenhuma fatura" />;
  return (
    <Table head={["Código", ...(showCompany ? ["Cliente"] : []), "Descrição", "Vencimento", "Valor", "Status", ""]}>
      {invoices.map((invoice) => (
        <tr key={invoice.id} className="hover:bg-muted/40">
          <td className="px-4 py-3"><CodeTag code={invoice.code} /></td>
          {showCompany && (
            <td className="px-4 py-3"><Link href={`/clientes/${invoice.company.id}`} className="hover:underline">{invoice.company.name}</Link></td>
          )}
          <td className="max-w-xs px-4 py-3">
            <p className="truncate">{invoice.description}</p>
            {invoice.project && <p className="text-xs text-muted-foreground">{invoice.project.name}</p>}
          </td>
          <td className="whitespace-nowrap px-4 py-3">{formatDateDisplay(invoice.dueDate)}</td>
          <td className="whitespace-nowrap px-4 py-3 font-semibold">{formatBRL(invoice.amount)}</td>
          <td className="px-4 py-3">
            <StatusBadge value={invoice.status} labels={INVOICE_STATUS_LABEL} tones={INVOICE_STATUS_TONE} />
            {invoice.paidDate && (
              <p className="mt-1 text-xs text-muted-foreground">
                {formatDateDisplay(invoice.paidDate)} {invoice.method ? `· ${PAYMENT_METHOD_LABEL[invoice.method]}` : ""}
              </p>
            )}
          </td>
          <td className="px-4 py-3"><InvoiceActions invoiceId={invoice.id} status={invoice.status} /></td>
        </tr>
      ))}
    </Table>
  );
}

// ---------- Documentos ----------
export type DocumentRow = Prisma.DocumentGetPayload<{
  include: { company: { select: { id: true; name: true } }; project: { select: { name: true } }; signature: { select: { signerName: true; signedAt: true; ip: true; otpVerified: true } } };
}>;

export function DocumentsTable({ documents, showCompany = true }: { documents: DocumentRow[]; showCompany?: boolean }) {
  if (documents.length === 0) return <EmptyState title="Nenhum documento" />;
  return (
    <Table head={["Código", ...(showCompany ? ["Cliente"] : []), "Documento", "Status", "Assinatura", ""]}>
      {documents.map((document) => (
        <tr key={document.id} className="hover:bg-muted/40">
          <td className="px-4 py-3"><CodeTag code={document.code} /></td>
          {showCompany && <td className="px-4 py-3"><Link href={`/clientes/${document.company.id}`} className="hover:underline">{document.company.name}</Link></td>}
          <td className="px-4 py-3">
            <p className="font-medium">{document.title}</p>
            <p className="text-xs text-muted-foreground">{DOCUMENT_TYPE_LABEL[document.type]}{document.project ? ` · ${document.project.name}` : ""}</p>
            <p className="font-mono text-[10px] text-muted-foreground" title={document.sha256}>SHA-256 {document.sha256.slice(0, 16)}…</p>
          </td>
          <td className="px-4 py-3"><StatusBadge value={document.status} labels={DOCUMENT_STATUS_LABEL} tones={DOCUMENT_STATUS_TONE} /></td>
          <td className="px-4 py-3 text-xs text-muted-foreground">
            {document.signature ? (
              <>
                <p className="font-medium text-foreground">{document.signature.signerName}</p>
                <p>{formatDateTime(document.signature.signedAt)}</p>
                <p>IP {document.signature.ip ?? "-"} {document.signature.otpVerified ? "· código WhatsApp ✓" : ""}</p>
              </>
            ) : "-"}
          </td>
          <td className="px-4 py-3"><DocumentActions documentId={document.id} status={document.status} hasSigned={Boolean(document.signedPublicId)} /></td>
        </tr>
      ))}
    </Table>
  );
}

// ---------- Chamados ----------
export type TicketRow = Prisma.TicketGetPayload<{ include: { company: { select: { id: true; name: true } }; project: { select: { name: true } } } }>;

export function TicketsTable({ tickets, showCompany = true }: { tickets: TicketRow[]; showCompany?: boolean }) {
  if (tickets.length === 0) return <EmptyState title="Nenhum chamado" />;
  const now = new Date();
  return (
    <Table head={["Protocolo", ...(showCompany ? ["Cliente"] : []), "Assunto", "Prioridade", "Status", "Prazo"]}>
      {tickets.map((ticket) => {
        const late = !ticket.firstResponseAt && ticket.slaDueAt < now && ticket.status === "OPEN";
        return (
          <tr key={ticket.id} className="hover:bg-muted/40">
            <td className="px-4 py-3"><Link href={`/chamados/${ticket.id}`}><CodeTag code={ticket.code} /></Link></td>
            {showCompany && <td className="px-4 py-3">{ticket.company.name}</td>}
            <td className="max-w-sm px-4 py-3">
              <Link href={`/chamados/${ticket.id}`} className="block truncate font-medium hover:underline">{ticket.title}</Link>
              <p className="text-xs text-muted-foreground">{TICKET_TYPE_LABEL[ticket.type]}{ticket.project ? ` · ${ticket.project.name}` : ""} · {formatDateTime(ticket.createdAt)}</p>
            </td>
            <td className="px-4 py-3"><StatusBadge value={ticket.priority} labels={TICKET_PRIORITY_LABEL} tones={TICKET_PRIORITY_TONE} /></td>
            <td className="px-4 py-3"><StatusBadge value={ticket.status} labels={TICKET_STATUS_LABEL} tones={TICKET_STATUS_TONE} /></td>
            <td className={`whitespace-nowrap px-4 py-3 text-xs ${late ? "font-semibold text-destructive" : "text-muted-foreground"}`}>
              {ticket.firstResponseAt ? "Respondido" : ticket.status !== "OPEN" ? "-" : late ? `Atrasado (${relativeHours(ticket.slaDueAt)})` : relativeHours(ticket.slaDueAt)}
            </td>
          </tr>
        );
      })}
    </Table>
  );
}

// ---------- Projetos ----------
export type ProjectRow = Prisma.ProjectGetPayload<{ include: { company: { select: { id: true; name: true } } } }>;

export function ProjectsTable({ projects, companies, showCompany = true }: { projects: ProjectRow[]; companies: CompanyOption[]; showCompany?: boolean }) {
  if (projects.length === 0) return <EmptyState title="Nenhum projeto" />;
  return (
    <Table head={["Projeto", ...(showCompany ? ["Cliente"] : []), "Valor", "Próx. fatura", "Status", ""]}>
      {projects.map((project) => (
        <tr key={project.id} className="hover:bg-muted/40">
          <td className="px-4 py-3">
            <div className="flex items-center gap-2">
              {project.monitorEnabled && project.url && <MonitorDot state={project.monitorState} />}
              <span className="font-medium">{project.name}</span>
              <CodeTag code={project.code} />
            </div>
            {project.url && (
              <a href={project.url} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline">{project.url}</a>
            )}
          </td>
          {showCompany && <td className="px-4 py-3"><Link href={`/clientes/${project.company.id}`} className="hover:underline">{project.company.name}</Link></td>}
          <td className="whitespace-nowrap px-4 py-3">
            <span className="font-semibold">{formatBRL(project.amount)}</span>
            <p className="text-xs text-muted-foreground">{BILLING_CYCLE_LABEL[project.billingCycle]} · dia {project.dueDay}</p>
          </td>
          <td className="whitespace-nowrap px-4 py-3">{formatDateDisplay(project.nextDueDate)}</td>
          <td className="px-4 py-3"><StatusBadge value={project.status} labels={PROJECT_STATUS_LABEL} tones={PROJECT_STATUS_TONE} /></td>
          <td className="px-4 py-3">
            <ProjectActions
              companies={companies}
              project={{
                id: project.id,
                companyId: project.companyId,
                name: project.name,
                url: project.url ?? "",
                description: project.description ?? "",
                amount: Number(project.amount).toFixed(2),
                billingCycle: project.billingCycle,
                dueDay: project.dueDay,
                startDate: toDateInputValue(project.startDate),
                endDate: toDateInputValue(project.endDate),
                firstDueDate: toDateInputValue(project.nextDueDate ?? project.startDate),
                status: project.status,
                slaHours: project.slaHours ?? "",
                monitorEnabled: project.monitorEnabled,
                monitorNotifyClient: project.monitorNotifyClient,
              }}
            />
          </td>
        </tr>
      ))}
    </Table>
  );
}
