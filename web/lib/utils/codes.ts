import crypto from "crypto";

/**
 * Gera um código curto e pesquisável (hash) para registros: CH-7F3A9C, FAT-...
 * Alfabeto sem caracteres ambíguos (0/O, 1/I).
 */
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export type CodePrefix = "CH" | "FAT" | "CTR" | "PRJ";

export function generateCode(prefix: CodePrefix, length = 6): string {
  const bytes = crypto.randomBytes(length);
  let suffix = "";
  for (let index = 0; index < length; index++) {
    suffix += ALPHABET[bytes[index] % ALPHABET.length];
  }
  return `${prefix}-${suffix}`;
}

/** Normaliza o texto digitado na busca: " ch 7f3a9c " => "CH-7F3A9C" */
export function normalizeCodeQuery(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, "");
  const match = cleaned.match(/^(CH|FAT|CTR|PRJ)-?([A-Z0-9]{4,10})$/);
  return match ? `${match[1]}-${match[2]}` : cleaned;
}

export function sha256Hex(data: Buffer | string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

/** Comparação em tempo constante de segredos */
export function safeEqual(received: string, expected: string): boolean {
  if (!received || !expected) return false;
  const receivedBuffer = Buffer.from(received, "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");
  if (receivedBuffer.length !== expectedBuffer.length) return false;
  return crypto.timingSafeEqual(receivedBuffer, expectedBuffer);
}
