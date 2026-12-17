import "server-only";
import { MessageAuthor, TicketPriority, TicketStatus, type TicketType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";
import { generateCode } from "@/lib/utils/codes";
import { createWithUniqueCode } from "@/lib/utils/unique";
import { uploadPrivateFile } from "@/lib/services/storage/cloudinary";
import { notifySlaBreaches, notifyTicketOpened, notifyTicketReply, notifyTicketStatus } from "@/lib/whatsapp/messages";
import { BusinessError } from "@/lib/actions";
import { TICKET_STATUS_LABEL } from "@/lib/labels";

export function slaHoursFor(priority: TicketPriority, projectSlaHours?: number | null): number {
  const config = env();
  const byPriority: Record<TicketPriority, number> = {
    URGENT: config.SLA_HOURS_URGENT,
    HIGH: config.SLA_HOURS_HIGH,
    NORMAL: config.SLA_HOURS_NORMAL,
    LOW: config.SLA_HOURS_LOW,
  };
  // O SLA do projeto vale como teto (nunca deixa uma prioridade urgente mais lenta)
  return projectSlaHours ? Math.min(projectSlaHours, byPriority[priority]) : byPriority[priority];
}

export interface UploadedAttachment {
  buffer: Buffer;
  name: string;
  mime: string;
}

async function saveAttachments(messageId: string, companyId: string, files: UploadedAttachment[]) {
  for (const file of files) {
    const stored = await uploadPrivateFile({
      buffer: file.buffer,
      originalName: file.name,
      mimeType: file.mime,
      folder: `companies/${companyId}/tickets`,
    });
    await prisma.ticketAttachment.create({
      data: {
        messageId,
        publicId: stored.publicId,
        resource: stored.resource,
        fileName: file.name,
        fileSize: stored.fileSize,
        mimeType: stored.mimeType,
        sha256: stored.sha256,
      },
    });
  }
}

export async function createTicket(params: {
  companyId: string;
  projectId?: string;
  openedByContactId?: string;
  author: { userId: string; name: string; type: "ADMIN" | "CLIENT" };
  type: TicketType;
  priority: TicketPriority;
  title: string;
  description: string;
  attachments: UploadedAttachment[];
}) {
  let projectSla: number | null = null;
  if (params.projectId) {
    const project = await prisma.project.findFirst({
      where: { id: params.projectId, companyId: params.companyId },
      select: { slaHours: true },
    });
    if (!project) throw new BusinessError("Projeto inválido para este cliente.");
    projectSla = project.slaHours;
  }

  const slaDueAt = new Date(Date.now() + slaHoursFor(params.priority, projectSla) * 3_600_000);
  const isAdmin = params.author.type === "ADMIN";

  const ticket = await createWithUniqueCode(() =>
    prisma.ticket.create({
      data: {
        code: generateCode("CH"),
        companyId: params.companyId,
        projectId: params.projectId || null,
        openedById: params.openedByContactId || null,
        type: params.type,
        priority: params.priority,
        title: params.title,
        description: params.description,
        slaDueAt,
        // Chamado aberto pelo admin já conta como respondido
        firstResponseAt: isAdmin ? new Date() : null,
        messages: {
          create: {
            authorId: params.author.userId,
            authorType: isAdmin ? MessageAuthor.ADMIN : MessageAuthor.CLIENT,
            authorName: params.author.name,
            body: params.description,
          },
        },
      },
      include: { messages: { select: { id: true } } },
    }),
  );

  if (params.attachments.length > 0) {
    await saveAttachments(ticket.messages[0].id, params.companyId, params.attachments);
  }

  notifyTicketOpened(ticket.id, isAdmin).catch((error) => console.warn("[tickets] WhatsApp:", error));
  return ticket;
}

const CLOSED_STATUSES: TicketStatus[] = [TicketStatus.RESOLVED, TicketStatus.CLOSED];

export async function replyTicket(params: {
  ticketId: string;
  author: { userId: string; name: string; type: "ADMIN" | "CLIENT" };
  body: string;
  isInternal: boolean;
  newStatus?: TicketStatus;
  attachments: UploadedAttachment[];
}) {
  const ticket = await prisma.ticket.findUnique({ where: { id: params.ticketId } });
  if (!ticket) throw new BusinessError("Chamado não encontrado.");
  const isAdmin = params.author.type === "ADMIN";
  if (!isAdmin && ticket.status === TicketStatus.CLOSED) {
    throw new BusinessError("Este chamado foi finalizado. Abra um novo chamado.");
  }

  const isInternal = isAdmin && params.isInternal;
  const message = await prisma.ticketMessage.create({
    data: {
      ticketId: ticket.id,
      authorId: params.author.userId,
      authorType: isAdmin ? MessageAuthor.ADMIN : MessageAuthor.CLIENT,
      authorName: params.author.name,
      body: params.body,
      isInternal,
    },
  });
  if (params.attachments.length > 0) await saveAttachments(message.id, ticket.companyId, params.attachments);

  // Status automático
  let status = ticket.status;
  if (isAdmin && !isInternal) {
    status = params.newStatus ?? (ticket.status === TicketStatus.OPEN ? TicketStatus.IN_PROGRESS : ticket.status);
  } else if (isAdmin && params.newStatus) {
    status = params.newStatus;
  } else if (!isAdmin) {
    // Cliente respondeu: reabre se estava resolvido/aguardando
    if (ticket.status === TicketStatus.WAITING_CLIENT || ticket.status === TicketStatus.RESOLVED) {
      status = TicketStatus.IN_PROGRESS;
    }
  }

  await prisma.ticket.update({
    where: { id: ticket.id },
    data: {
      status,
      firstResponseAt: isAdmin && !isInternal && !ticket.firstResponseAt ? new Date() : undefined,
      resolvedAt: status === TicketStatus.RESOLVED ? new Date() : CLOSED_STATUSES.includes(status) ? undefined : null,
      closedAt: status === TicketStatus.CLOSED ? new Date() : null,
    },
  });

  if (!isInternal) {
    notifyTicketReply(ticket.id, isAdmin ? "ADMIN" : "CLIENT", params.body).catch(() => {});
  }
  if (status !== ticket.status && isAdmin && CLOSED_STATUSES.includes(status)) {
    notifyTicketStatus(ticket.id, status).catch(() => {});
  }
  return message;
}

export async function updateTicketStatus(ticketId: string, status: TicketStatus, priority?: TicketPriority) {
  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) throw new BusinessError("Chamado não encontrado.");

  await prisma.ticket.update({
    where: { id: ticketId },
    data: {
      status,
      priority,
      resolvedAt: status === TicketStatus.RESOLVED ? new Date() : status === TicketStatus.CLOSED ? ticket.resolvedAt ?? new Date() : null,
      closedAt: status === TicketStatus.CLOSED ? new Date() : null,
      firstResponseAt: ticket.firstResponseAt ?? (status !== TicketStatus.OPEN ? new Date() : null),
    },
  });

  if (status !== ticket.status) {
    await prisma.ticketMessage.create({
      data: {
        ticketId,
        authorType: MessageAuthor.SYSTEM,
        authorName: "Sistema",
        body: `Status alterado para: ${TICKET_STATUS_LABEL[status]}`,
      },
    });
    notifyTicketStatus(ticketId, status).catch(() => {});
  }
}

/** Job horário: avisa o admin de chamados sem primeira resposta perto do prazo ou atrasados */
export async function checkSlaAlerts() {
  const now = new Date();
  const soon = new Date(now.getTime() + 2 * 3_600_000);
  const tickets = await prisma.ticket.findMany({
    where: {
      firstResponseAt: null,
      status: { in: [TicketStatus.OPEN] },
      slaDueAt: { lte: soon },
      OR: [{ slaAlertSentAt: null }, { slaAlertSentAt: { lt: new Date(now.getTime() - 6 * 3_600_000) } }],
    },
    include: { company: { select: { name: true } } },
    take: 30,
  });

  await notifySlaBreaches(
    tickets.map((ticket) => ({
      id: ticket.id,
      code: ticket.code,
      title: ticket.title,
      companyName: ticket.company.name,
      late: ticket.slaDueAt < now,
    })),
  );
  if (tickets.length > 0) {
    await prisma.ticket.updateMany({
      where: { id: { in: tickets.map((ticket) => ticket.id) } },
      data: { slaAlertSentAt: now },
    });
  }
  return { alerted: tickets.length };
}
