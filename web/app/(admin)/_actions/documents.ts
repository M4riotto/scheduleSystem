"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-guards";
import { BusinessError, runAction } from "@/lib/actions";
import { documentUploadSchema } from "@/lib/validation/schemas";
import { idSchema } from "@/lib/validation/common";
import { readUploadedFile } from "@/lib/services/storage/cloudinary";
import { deleteDocument, uploadDocument } from "@/lib/services/documents/service";
import { notifyDocumentToSign } from "@/lib/whatsapp/messages";

export async function uploadDocumentAction(formData: FormData) {
  return runAction(async () => {
    const admin = await requireAdmin();
    const data = documentUploadSchema.parse({
      companyId: formData.get("companyId"),
      projectId: formData.get("projectId") || "",
      type: formData.get("type"),
      title: formData.get("title"),
      description: formData.get("description") || undefined,
      notify: formData.get("notify") === "on" || formData.get("notify") === "true",
    });
    const file = await readUploadedFile(formData.get("file")).catch((error: Error) => {
      throw new BusinessError(error.message);
    });
    const document = await uploadDocument({ ...data, file, uploadedById: admin.id });
    revalidatePath("/contratos");
    revalidatePath(`/clientes/${data.companyId}`);
    return { id: document.id, code: document.code };
  }, "Documento enviado.");
}

export async function deleteDocumentAction(documentId: unknown) {
  return runAction(async () => {
    await requireAdmin();
    const id = idSchema.parse(documentId);
    const document = await prisma.document.findUnique({ where: { id }, select: { companyId: true } });
    await deleteDocument(id);
    revalidatePath("/contratos");
    if (document) revalidatePath(`/clientes/${document.companyId}`);
    return null;
  }, "Documento excluído.");
}

export async function cancelDocumentAction(documentId: unknown) {
  return runAction(async () => {
    await requireAdmin();
    const id = idSchema.parse(documentId);
    await prisma.document.update({ where: { id }, data: { status: "CANCELLED" } });
    revalidatePath("/contratos");
    return null;
  }, "Documento cancelado.");
}

export async function resendSignatureRequestAction(documentId: unknown) {
  return runAction(async () => {
    await requireAdmin();
    const id = idSchema.parse(documentId);
    const document = await prisma.document.findUnique({ where: { id } });
    if (document?.status !== "PENDING_SIGNATURE") throw new BusinessError("Documento não está aguardando assinatura.");
    const sent = await notifyDocumentToSign(id);
    if (!sent) throw new BusinessError("Nenhum contato recebeu a mensagem (verifique os WhatsApps e o bot).");
    return null;
  }, "Pedido de assinatura reenviado.");
}
