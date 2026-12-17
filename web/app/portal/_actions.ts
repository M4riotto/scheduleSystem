"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import type { TicketPriority, TicketType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireClient } from "@/lib/auth-guards";
import { BusinessError, runAction } from "@/lib/actions";
import { idSchema } from "@/lib/validation/common";
import { newTicketSchema, signDocumentSchema, ticketReplySchema } from "@/lib/validation/schemas";
import { paymentService } from "@/lib/services/payment/service";
import { readUploadedFile } from "@/lib/services/storage/cloudinary";
import { createTicket, replyTicket, type UploadedAttachment } from "@/lib/services/tickets/service";
import { requestSignatureCode, signDocument } from "@/lib/services/documents/service";

/**
 * Ações da Área do Cliente.
 * Regra de ouro: TODO acesso filtra pelo companyId da sessão — nunca por um id vindo do navegador.
 */

async function readFiles(formData: FormData): Promise<UploadedAttachment[]> {
  const files = formData.getAll("files").filter((file) => file instanceof File && file.size > 0);
  if (files.length > 5) throw new BusinessError("Envie no máximo 5 arquivos.");
  const result: UploadedAttachment[] = [];
  for (const file of files) {
    result.push(await readUploadedFile(file).catch((error: Error) => { throw new BusinessError(error.message); }));
  }
  return result;
}

export async function payInvoiceAction(invoiceId: unknown) {
  return runAction(async () => {
    const client = await requireClient();
    const id = idSchema.parse(invoiceId);
    const invoice = await prisma.invoice.findFirst({ where: { id, companyId: client.companyId }, select: { id: true } });
    if (!invoice) throw new BusinessError("Fatura não encontrada.");
    try {
      return { url: await paymentService.getCheckoutLink(invoice.id) };
    } catch (error) {
      throw new BusinessError(error instanceof Error ? error.message : "Pagamento indisponível no momento.");
    }
  });
}

export async function clientCreateTicketAction(formData: FormData) {
  return runAction(async () => {
    const client = await requireClient();
    const data = newTicketSchema.parse({
      projectId: formData.get("projectId") || "",
      type: formData.get("type"),
      priority: formData.get("priority") || "NORMAL",
      title: formData.get("title"),
      description: formData.get("description"),
    });

    // Anti-spam simples: no máximo 10 chamados por hora por empresa
    const recent = await prisma.ticket.count({
      where: { companyId: client.companyId, createdAt: { gte: new Date(Date.now() - 3_600_000) } },
    });
    if (recent >= 10) throw new BusinessError("Muitos chamados em pouco tempo. Aguarde um pouco ou responda um chamado existente.");

    const ticket = await createTicket({
      companyId: client.companyId,
      projectId: data.projectId,
      openedByContactId: client.contactId,
      author: { userId: client.id, name: client.name, type: "CLIENT" },
      type: data.type as TicketType,
      priority: data.priority as TicketPriority,
      title: data.title,
      description: data.description,
      attachments: await readFiles(formData),
    });
    revalidatePath("/portal/chamados");
    return { id: ticket.id, code: ticket.code };
  }, "Chamado aberto! Você receberá as atualizações no WhatsApp.");
}

export async function clientReplyTicketAction(formData: FormData) {
  return runAction(async () => {
    const client = await requireClient();
    const data = ticketReplySchema.parse({
      ticketId: formData.get("ticketId"),
      body: formData.get("body"),
      isInternal: false,
    });
    const ticket = await prisma.ticket.findFirst({ where: { id: data.ticketId, companyId: client.companyId }, select: { id: true } });
    if (!ticket) throw new BusinessError("Chamado não encontrado.");
    await replyTicket({
      ticketId: ticket.id,
      author: { userId: client.id, name: client.name, type: "CLIENT" },
      body: data.body,
      isInternal: false,
      attachments: await readFiles(formData),
    });
    revalidatePath(`/portal/chamados/${ticket.id}`);
    return null;
  }, "Mensagem enviada.");
}

export async function requestSignatureCodeAction(documentId: unknown) {
  return runAction(async () => {
    const client = await requireClient();
    const id = idSchema.parse(documentId);
    return requestSignatureCode({ documentId: id, contactId: client.contactId, companyId: client.companyId });
  }, "Código enviado para o seu WhatsApp.");
}

export async function signDocumentAction(input: unknown) {
  return runAction(async () => {
    const client = await requireClient();
    const data = signDocumentSchema.parse(input);
    const requestHeaders = await headers();
    const ip = requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() || requestHeaders.get("x-real-ip") || null;

    await signDocument({
      documentId: data.documentId,
      contactId: client.contactId,
      companyId: client.companyId,
      userEmail: client.email,
      code: data.code,
      signerDocument: data.signerDocument,
      signaturePng: data.signaturePng,
      ip,
      userAgent: requestHeaders.get("user-agent"),
    });
    revalidatePath("/portal/contratos");
    revalidatePath("/portal");
    return null;
  }, "Documento assinado com sucesso!");
}
