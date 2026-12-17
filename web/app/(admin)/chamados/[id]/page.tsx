import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { pageRequireAdmin } from "@/lib/auth-guards";
import { TICKET_PRIORITY_LABEL, TICKET_PRIORITY_TONE, TICKET_STATUS_LABEL, TICKET_STATUS_TONE, TICKET_TYPE_LABEL } from "@/lib/labels";
import { formatDateTime, relativeHours } from "@/lib/utils/format";
import { formatPhoneDisplay } from "@/lib/utils/masks";
import { CodeTag, Section } from "@/app/_components/shared/ui-bits";
import { StatusBadge } from "@/app/_components/shared/status-badge";
import { TicketThread } from "@/app/_components/tickets/thread";
import { TicketReplyForm } from "@/app/_components/tickets/reply-form";
import { adminReplyTicketAction } from "../../_actions/tickets";
import { TicketControls } from "./ticket-controls";

export const metadata = { title: "Chamado" };

export default async function AdminTicketPage({ params }: { params: Promise<{ id: string }> }) {
  await pageRequireAdmin();
  const { id } = await params;
  const ticket = await prisma.ticket.findUnique({
    where: { id },
    include: {
      company: { select: { id: true, name: true } },
      project: { select: { name: true, url: true } },
      openedBy: { select: { name: true, email: true, phone: true } },
      messages: { include: { attachments: true }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!ticket) notFound();

  const late = !ticket.firstResponseAt && ticket.slaDueAt < new Date();

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <div className="space-y-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <CodeTag code={ticket.code} />
            <StatusBadge value={ticket.status} labels={TICKET_STATUS_LABEL} tones={TICKET_STATUS_TONE} />
            <StatusBadge value={ticket.priority} labels={TICKET_PRIORITY_LABEL} tones={TICKET_PRIORITY_TONE} />
          </div>
          <h1 className="font-heading text-xl font-bold">{ticket.title}</h1>
        </div>
        <TicketThread messages={ticket.messages} viewer="ADMIN" />
        <TicketReplyForm ticketId={ticket.id} action={adminReplyTicketAction} isAdmin />
      </div>

      <aside className="space-y-4">
        <Section title="Detalhes">
          <dl className="space-y-2 text-sm">
            <div><dt className="text-xs text-muted-foreground">Cliente</dt><dd><Link href={`/clientes/${ticket.company.id}`} className="hover:underline">{ticket.company.name}</Link></dd></div>
            {ticket.project && <div><dt className="text-xs text-muted-foreground">Projeto</dt><dd>{ticket.project.name}</dd></div>}
            <div><dt className="text-xs text-muted-foreground">Tipo</dt><dd>{TICKET_TYPE_LABEL[ticket.type]}</dd></div>
            {ticket.openedBy && (
              <div><dt className="text-xs text-muted-foreground">Aberto por</dt><dd>{ticket.openedBy.name}<br /><span className="text-xs text-muted-foreground">{ticket.openedBy.email} {formatPhoneDisplay(ticket.openedBy.phone)}</span></dd></div>
            )}
            <div><dt className="text-xs text-muted-foreground">Aberto em</dt><dd>{formatDateTime(ticket.createdAt)}</dd></div>
            <div>
              <dt className="text-xs text-muted-foreground">Prazo de 1ª resposta</dt>
              <dd className={late ? "font-semibold text-destructive" : ""}>
                {formatDateTime(ticket.slaDueAt)}
                <span className="block text-xs">{ticket.firstResponseAt ? `Respondido em ${formatDateTime(ticket.firstResponseAt)}` : relativeHours(ticket.slaDueAt)}</span>
              </dd>
            </div>
            {ticket.resolvedAt && <div><dt className="text-xs text-muted-foreground">Resolvido em</dt><dd>{formatDateTime(ticket.resolvedAt)}</dd></div>}
          </dl>
        </Section>
        <TicketControls ticketId={ticket.id} status={ticket.status} priority={ticket.priority} />
      </aside>
    </div>
  );
}
