"use server";

import { revalidatePath } from "next/cache";
import type { TicketPriority, TicketStatus, TicketType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-guards";
import { BusinessError, runAction } from "@/lib/actions";
import { adminNewTicketSchema, ticketReplySchema, ticketUpdateSchema } from "@/lib/validation/schemas";
import { readUploadedFile } from "@/lib/services/storage/cloudinary";
import { createTicket, replyTicket, updateTicketStatus, type UploadedAttachment } from "@/lib/services/tickets/service";

const MAX_FILES = 5;

async function readFiles(formData: FormData): Promise<UploadedAttachment[]> {
  const files = formData.getAll("files").filter((file) => file instanceof File && file.size > 0);
  if (files.length > MAX_FILES) throw new BusinessError(`Envie no máximo ${MAX_FILES} arquivos.`);
  const result: UploadedAttachment[] = [];
  for (const file of files) {
    result.push(await readUploadedFile(file).catch((error: Error) => { throw new BusinessError(error.message); }));
  }
  return result;
}

export async function adminCreateTicketAction(formData: FormData) {
  return runAction(async () => {
    const admin = await requireAdmin();
    const data = adminNewTicketSchema.parse({
      companyId: formData.get("companyId"),
      projectId: formData.get("projectId") || "",
      type: formData.get("type"),
      priority: formData.get("priority") || "NORMAL",
      title: formData.get("title"),
      description: formData.get("description"),
    });
    const company = await prisma.company.findUnique({ where: { id: data.companyId }, select: { id: true } });
    if (!company) throw new BusinessError("Cliente não encontrado.");
    const ticket = await createTicket({
      companyId: data.companyId,
      projectId: data.projectId,
      author: { userId: admin.id, name: admin.name, type: "ADMIN" },
      type: data.type as TicketType,
      priority: data.priority as TicketPriority,
      title: data.title,
      description: data.description,
      attachments: await readFiles(formData),
    });
    revalidatePath("/chamados");
    return { id: ticket.id, code: ticket.code };
  }, "Chamado aberto.");
}

export async function adminReplyTicketAction(formData: FormData) {
  return runAction(async () => {
    const admin = await requireAdmin();
    const data = ticketReplySchema.parse({
      ticketId: formData.get("ticketId"),
      body: formData.get("body"),
      isInternal: formData.get("isInternal") === "true",
      newStatus: formData.get("newStatus") || undefined,
    });
    await replyTicket({
      ticketId: data.ticketId,
      author: { userId: admin.id, name: admin.name, type: "ADMIN" },
      body: data.body,
      isInternal: data.isInternal,
      newStatus: data.newStatus as TicketStatus | undefined,
      attachments: await readFiles(formData),
    });
    revalidatePath(`/chamados/${data.ticketId}`);
    revalidatePath("/chamados");
    return null;
  }, "Resposta enviada.");
}

export async function updateTicketAction(input: unknown) {
  return runAction(async () => {
    await requireAdmin();
    const data = ticketUpdateSchema.parse(input);
    const ticket = await prisma.ticket.findUnique({ where: { id: data.ticketId } });
    if (!ticket) throw new BusinessError("Chamado não encontrado.");
    await updateTicketStatus(
      data.ticketId,
      (data.status ?? ticket.status) as TicketStatus,
      data.priority as TicketPriority | undefined,
    );
    revalidatePath(`/chamados/${data.ticketId}`);
    revalidatePath("/chamados");
    return null;
  }, "Chamado atualizado.");
}
