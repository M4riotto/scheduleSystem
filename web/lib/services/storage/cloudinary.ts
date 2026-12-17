import "server-only";
import path from "path";
import crypto from "crypto";
import { v2 as cloudinary, UploadApiResponse } from "cloudinary";
import { env } from "@/lib/env";
import { sha256Hex } from "@/lib/utils/codes";

/**
 * Armazenamento PRIVADO no Cloudinary.
 * Os arquivos são enviados com type "private": não existe URL pública.
 * O download só acontece por URL assinada de curta duração, gerada depois
 * de checar a permissão do usuário (ver app/api/files).
 */
export const ALLOWED_UPLOAD_MIME: Record<string, string> = {
  "application/pdf": ".pdf",
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "text/plain": ".txt",
  "application/zip": ".zip",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
};

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10MB

let configured = false;
function ensureConfigured() {
  if (configured) return;
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = env();
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new Error("Cloudinary não configurado (CLOUDINARY_CLOUD_NAME / API_KEY / API_SECRET).");
  }
  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
    secure: true,
  });
  configured = true;
}

/** Confere a assinatura real do arquivo (magic bytes) — não confia no mime enviado pelo navegador */
export function detectMime(buffer: Buffer, declaredMime: string): string | null {
  const head = buffer.subarray(0, 8);
  if (head.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (head[0] === 0x89 && head.subarray(1, 4).toString("latin1") === "PNG") return "image/png";
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "image/jpeg";
  if (buffer.subarray(0, 4).toString("latin1") === "RIFF" && buffer.subarray(8, 12).toString("latin1") === "WEBP") {
    return "image/webp";
  }
  if (head[0] === 0x50 && head[1] === 0x4b) {
    // ZIP (docx/xlsx também são zip)
    return declaredMime.includes("openxmlformats") ? declaredMime : "application/zip";
  }
  if (declaredMime === "text/plain" && !buffer.subarray(0, 1024).includes(0)) return "text/plain";
  return null;
}

export interface StoredFile {
  publicId: string;
  resource: "raw" | "image";
  fileName: string;
  fileSize: number;
  mimeType: string;
  sha256: string;
}

function slugify(value: string): string {
  return (
    value
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "arquivo"
  );
}

export async function uploadPrivateFile(params: {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  folder: string; // ex: "companies/<id>/documents"
}): Promise<StoredFile> {
  ensureConfigured();
  const { buffer, originalName, mimeType, folder } = params;

  const extension = ALLOWED_UPLOAD_MIME[mimeType] || path.extname(originalName).toLowerCase();
  const baseName = slugify(path.basename(originalName, path.extname(originalName)));
  const publicIdBase = `${baseName}_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  // Tudo como "raw": o Cloudinary entrega o arquivo exatamente como foi enviado
  const resource = "raw" as const;

  const uploaded = await new Promise<UploadApiResponse>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: `${env().CLOUDINARY_ROOT_FOLDER}/${folder}`,
        public_id: `${publicIdBase}${extension}`,
        resource_type: resource,
        type: "private",
        overwrite: false,
      },
      (error, result) => (error || !result ? reject(error || new Error("Falha no upload")) : resolve(result)),
    );
    stream.end(buffer);
  });

  return {
    publicId: uploaded.public_id,
    resource,
    fileName: `${baseName}${extension}`,
    fileSize: buffer.length,
    mimeType,
    sha256: sha256Hex(buffer),
  };
}

/** URL temporária (padrão 5 min) para baixar um arquivo privado */
export function signedDownloadUrl(publicId: string, resource = "raw", expiresInSeconds = 300): string {
  ensureConfigured();
  return cloudinary.utils.private_download_url(publicId, "", {
    resource_type: resource,
    type: "private",
    expires_at: Math.floor(Date.now() / 1000) + expiresInSeconds,
    attachment: false,
  });
}

export async function readPrivateFile(publicId: string, resource = "raw"): Promise<Buffer> {
  const response = await fetch(signedDownloadUrl(publicId, resource, 120), { cache: "no-store" });
  if (!response.ok) throw new Error(`Falha ao ler arquivo (${response.status}).`);
  return Buffer.from(await response.arrayBuffer());
}

export async function deletePrivateFile(publicId: string, resource = "raw"): Promise<void> {
  try {
    ensureConfigured();
    await cloudinary.uploader.destroy(publicId, { resource_type: resource, type: "private", invalidate: true });
  } catch (error) {
    console.warn("[storage] Falha ao remover arquivo:", error);
  }
}

/** Lê e valida um File vindo de FormData */
export async function readUploadedFile(file: unknown): Promise<{ buffer: Buffer; name: string; mime: string }> {
  if (!(file instanceof File) || file.size === 0) throw new Error("Selecione um arquivo.");
  if (file.size > MAX_UPLOAD_BYTES) throw new Error("Arquivo maior que 10MB.");
  const buffer = Buffer.from(await file.arrayBuffer());
  const mime = detectMime(buffer, file.type);
  if (!mime || !ALLOWED_UPLOAD_MIME[mime]) {
    throw new Error("Tipo de arquivo não permitido. Envie PDF, imagem, DOCX, XLSX, ZIP ou TXT.");
  }
  return { buffer, name: file.name.slice(0, 120), mime };
}
