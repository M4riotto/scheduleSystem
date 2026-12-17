import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { pageRequireClient } from "@/lib/auth-guards";
import { TICKET_PRIORITY_LABEL, TICKET_PRIORITY_TONE, TICKET_STATUS_LABEL, TICKET_STATUS_TONE, TICKET_TYPE_LABEL } from "@/lib/labels";
import { formatDateTime } from "@/lib/utils/format";
import { CodeTag } from "@/app/_components/shared/ui-bits";
import { StatusBadge } from "@/app/_components/shared/status-badge";
import { TicketThread } from "@/app/_components/tickets/thread";
import { TicketReplyForm } from "@/app/_components/tickets/reply-form";
import { clientReplyTicketAction } from "../../_actions";

export const metadata = { title: "Chamado" };

export default async function PortalTicketPage({ params }: { params: Promise<{ id: string }> }) {
  const client = await pageRequireClient();
  const { id } = await params;
  const ticket = await prisma.ticket.findFirst({
    where: { id, companyId: client.companyId },
    include: {
      project: { select: { name: true } },
      // Notas internas nunca saem do servidor para o cliente
      messages: { where: { isInternal: false }, include: { attachments: true }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!ticket) notFound();

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <CodeTag code={ticket.code} />
          <StatusBadge value={ticket.status} labels={TICKET_STATUS_LABEL} tones={TICKET_STATUS_TONE} />
          <StatusBadge value={ticket.priority} labels={TICKET_PRIORITY_LABEL} tones={TICKET_PRIORITY_TONE} />
        </div>
        <h1 className="font-heading text-xl font-bold">{ticket.title}</h1>
        <p className="text-xs text-muted-foreground">
          {TICKET_TYPE_LABEL[ticket.type]}{ticket.project ? ` · ${ticket.project.name}` : ""} · aberto em {formatDateTime(ticket.createdAt)}
        </p>
      </div>
      <TicketThread messages={ticket.messages} viewer="CLIENT" />
      <TicketReplyForm ticketId={ticket.id} action={clientReplyTicketAction} isAdmin={false} disabled={ticket.status === "CLOSED"} />
    </div>
  );
}
