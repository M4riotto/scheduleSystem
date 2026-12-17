import "server-only";
import crypto from "crypto";
import { DocumentStatus, DocumentType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";
import { APP_CONFIG } from "@/lib/config/app";
import { BusinessError } from "@/lib/actions";
import { generateCode, sha256Hex } from "@/lib/utils/codes";
import { createWithUniqueCode } from "@/lib/utils/unique";
import { formatDocument } from "@/lib/utils/format";
import { formatPhoneDisplay } from "@/lib/utils/masks";
import { deletePrivateFile, readPrivateFile, uploadPrivateFile } from "@/lib/services/storage/cloudinary";
import { stampSignature } from "./pdf-signer";
import { notifyDocumentSigned, notifyDocumentToSign, sendSignatureCode } from "@/lib/whatsapp/messages";

const CODE_TTL_MS = 10 * 60 * 1000;
const CODE_RESEND_MS = 60 * 1000;
const CODE_MAX_ATTEMPTS = 5;

export const CONSENT_TEXT =
  "Declaro que li integralmente este documento e concordo com todas as suas cláusulas, assinando-o eletronicamente.";

export async function uploadDocument(params: {
  companyId: string;
  projectId?: string;
  type: DocumentType;
  title: string;
  description?: string;
  file: { buffer: Buffer; name: string; mime: string };
  uploadedById: string;
  notify: boolean;
}) {
  const company = await prisma.company.findUnique({ where: { id: params.companyId }, select: { id: true } });
  if (!company) throw new BusinessError("Cliente não encontrado.");
  if (params.projectId) {
    const project = await prisma.project.findFirst({ where: { id: params.projectId, companyId: params.companyId } });
    if (!project) throw new BusinessError("Projeto não pertence a este cliente.");
  }
  const needsSignature = params.type === DocumentType.CONTRACT || params.type === DocumentType.ADDENDUM;
  if (needsSignature && params.file.mime !== "application/pdf") {
    throw new BusinessError("Contratos e aditivos precisam ser PDF para receber a assinatura.");
  }

  const stored = await uploadPrivateFile({
    buffer: params.file.buffer,
    originalName: params.file.name,
    mimeType: params.file.mime,
    folder: `companies/${params.companyId}/documents`,
  });

  const document = await createWithUniqueCode(() =>
    prisma.document.create({
      data: {
        code: generateCode("CTR"),
        companyId: params.companyId,
        projectId: params.projectId || null,
        type: params.type,
        title: params.title,
        description: params.description,
        filePublicId: stored.publicId,
        fileResource: stored.resource,
        fileName: stored.fileName,
        fileSize: stored.fileSize,
        mimeType: stored.mimeType,
        sha256: stored.sha256,
        status: needsSignature ? DocumentStatus.PENDING_SIGNATURE : DocumentStatus.ACTIVE,
        uploadedById: params.uploadedById,
      },
    }),
  );

  if (needsSignature && params.notify) {
    notifyDocumentToSign(document.id).catch(() => {});
  }
  return document;
}

function hashCode(documentId: string, contactId: string, code: string): string {
  // HMAC com o segredo do sistema: o código nunca fica salvo em texto puro
  return crypto
    .createHmac("sha256", env().BETTER_AUTH_SECRET)
    .update(`${documentId}:${contactId}:${code}`)
    .digest("hex");
}

async function loadSignableDocument(documentId: string, companyId: string) {
  const document = await prisma.document.findUnique({ where: { id: documentId } });
  if (!document || document.companyId !== companyId) throw new BusinessError("Documento não encontrado.");
  if (document.status === DocumentStatus.SIGNED) throw new BusinessError("Este documento já foi assinado.");
  if (document.status !== DocumentStatus.PENDING_SIGNATURE) throw new BusinessError("Este documento não aceita assinatura.");
  return document;
}

/** Envia um código de 6 dígitos para o WhatsApp do contato */
export async function requestSignatureCode(params: { documentId: string; contactId: string; companyId: string }) {
  const document = await loadSignableDocument(params.documentId, params.companyId);
  const contact = await prisma.contact.findUnique({ where: { id: params.contactId } });
  if (!contact?.phone) {
    throw new BusinessError("Cadastre um WhatsApp no seu contato para receber o código. Fale com o suporte.");
  }

  const latest = await prisma.signatureCode.findFirst({
    where: { documentId: document.id, contactId: contact.id },
    orderBy: { createdAt: "desc" },
  });
  if (latest && Date.now() - latest.createdAt.getTime() < CODE_RESEND_MS) {
    throw new BusinessError("Aguarde 1 minuto para pedir um novo código.");
  }

  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
  await prisma.$transaction([
    prisma.signatureCode.updateMany({
      where: { documentId: document.id, contactId: contact.id, usedAt: null },
      data: { usedAt: new Date() }, // invalida códigos anteriores
    }),
    prisma.signatureCode.create({
      data: {
        documentId: document.id,
        contactId: contact.id,
        codeHash: hashCode(document.id, contact.id, code),
        expiresAt: new Date(Date.now() + CODE_TTL_MS),
      },
    }),
  ]);

  const sent = await sendSignatureCode(contact.phone, contact.name, code, document.code);
  if (!sent.success) throw new BusinessError("Não foi possível enviar o código no WhatsApp agora. Tente novamente.");

  const digits = contact.phone.replace(/\D/g, "");
  return { maskedPhone: `(••) •••••-${digits.slice(-4)}` };
}

async function verifySignatureCode(documentId: string, contactId: string, code: string) {
  const record = await prisma.signatureCode.findFirst({
    where: { documentId, contactId, usedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (!record || record.expiresAt < new Date()) throw new BusinessError("Código expirado. Peça um novo código.");
  if (record.attempts >= CODE_MAX_ATTEMPTS) throw new BusinessError("Muitas tentativas. Peça um novo código.");

  const expected = Buffer.from(record.codeHash, "hex");
  const received = Buffer.from(hashCode(documentId, contactId, code), "hex");
  if (expected.length !== received.length || !crypto.timingSafeEqual(expected, received)) {
    await prisma.signatureCode.update({ where: { id: record.id }, data: { attempts: { increment: 1 } } });
    throw new BusinessError("Código incorreto.");
  }
  await prisma.signatureCode.update({ where: { id: record.id }, data: { usedAt: new Date() } });
}

export async function signDocument(params: {
  documentId: string;
  contactId: string;
  companyId: string;
  userEmail: string;
  code?: string;
  signerDocument?: string;
  signaturePng: string;
  ip: string | null;
  userAgent: string | null;
}) {
  const document = await loadSignableDocument(params.documentId, params.companyId);
  const contact = await prisma.contact.findUnique({ where: { id: params.contactId } });
  if (!contact) throw new BusinessError("Contato não encontrado.");

  const requireOtp = env().SIGNATURE_REQUIRE_OTP;
  if (requireOtp) {
    if (!params.code) throw new BusinessError("Informe o código enviado ao seu WhatsApp.");
    await verifySignatureCode(document.id, contact.id, params.code);
  }

  const signaturePng = Buffer.from(params.signaturePng.replace(/^data:image\/png;base64,/, ""), "base64");
  if (signaturePng.subarray(1, 4).toString("latin1") !== "PNG") throw new BusinessError("Assinatura inválida.");

  // Confere a integridade do arquivo antes de assinar
  const original = await readPrivateFile(document.filePublicId, document.fileResource);
  const currentHash = sha256Hex(original);
  if (currentHash !== document.sha256) {
    console.error(`[documents] Hash divergente no documento ${document.code}`);
    throw new BusinessError("O arquivo não confere com o original. Assinatura bloqueada — fale com o suporte.");
  }

  const signedAt = new Date();
  const signerDocument = params.signerDocument || contact.cpf || null;
  const stamped = await stampSignature({
    originalPdf: original,
    signaturePng,
    documentCode: document.code,
    documentTitle: document.title,
    signerName: contact.name,
    signerDocument: signerDocument ? formatDocument(signerDocument) : null,
    signerEmail: params.userEmail,
    signerPhone: contact.phone ? formatPhoneDisplay(contact.phone) : null,
    signedAt,
    ip: params.ip,
    userAgent: params.userAgent,
    sha256Original: document.sha256,
    otpVerified: requireOtp,
    appName: APP_CONFIG.name,
    verifyUrl: `${APP_CONFIG.url}/verificar?codigo=${document.code}`,
  });

  const folder = `companies/${document.companyId}/documents`;
  const [signedFile, signatureFile] = await Promise.all([
    uploadPrivateFile({ buffer: stamped, originalName: `${document.code}-assinado.pdf`, mimeType: "application/pdf", folder }),
    uploadPrivateFile({ buffer: signaturePng, originalName: `${document.code}-rubrica.png`, mimeType: "image/png", folder }),
  ]);

  // Trava contra assinatura dupla em requisições simultâneas
  const result = await prisma.$transaction(async (transaction) => {
    const claimed = await transaction.document.updateMany({
      where: { id: document.id, status: DocumentStatus.PENDING_SIGNATURE },
      data: {
        status: DocumentStatus.SIGNED,
        signedAt,
        signedPublicId: signedFile.publicId,
        signedSha256: signedFile.sha256,
      },
    });
    if (claimed.count === 0) return null;
    return transaction.documentSignature.create({
      data: {
        documentId: document.id,
        contactId: contact.id,
        signaturePublicId: signatureFile.publicId,
        sha256AtSign: document.sha256,
        consentText: CONSENT_TEXT,
        ip: params.ip,
        userAgent: params.userAgent?.slice(0, 300) ?? null,
        signerName: contact.name,
        signerDocument,
        signerPhone: contact.phone,
        otpVerified: requireOtp,
        signedAt,
      },
    });
  });

  if (!result) {
    await Promise.all([deletePrivateFile(signedFile.publicId), deletePrivateFile(signatureFile.publicId)]);
    throw new BusinessError("Este documento já foi assinado.");
  }

  notifyDocumentSigned(document.id).catch(() => {});
  return result;
}

export async function deleteDocument(documentId: string) {
  const document = await prisma.document.findUnique({ where: { id: documentId }, include: { signature: true } });
  if (!document) throw new BusinessError("Documento não encontrado.");
  if (document.status === DocumentStatus.SIGNED) {
    throw new BusinessError("Documentos assinados não podem ser excluídos (valor jurídico). Cancele em vez de excluir.");
  }
  await prisma.document.delete({ where: { id: documentId } });
  await deletePrivateFile(document.filePublicId, document.fileResource);
}
