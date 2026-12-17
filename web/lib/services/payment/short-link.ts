import "server-only";
import crypto from "crypto";
import { env } from "@/lib/env";
import { APP_CONFIG } from "@/lib/config/app";
import { safeEqual } from "@/lib/utils/codes";

/**
 * Link curto de pagamento no PRÓPRIO domínio: https://seu-dominio/p/FAT-ABC123-k7p2x9qa
 * A assinatura (HMAC com o segredo do app) impede adivinhar o link de outra fatura.
 * Não usamos encurtadores de terceiros: o link de pagamento não passa por outra empresa
 * e o cliente vê o seu domínio, não um link genérico.
 */
const SIGNATURE_LENGTH = 10;

function sign(code: string): string {
  return crypto
    .createHmac("sha256", env().BETTER_AUTH_SECRET)
    .update(`pay:${code}`)
    .digest("base64url")
    .replace(/[-_]/g, "")
    .slice(0, SIGNATURE_LENGTH)
    .toLowerCase();
}

export function paymentShortLink(invoiceCode: string): string {
  return `${APP_CONFIG.url}/p/${invoiceCode}-${sign(invoiceCode)}`;
}

/** Devolve o código da fatura se o token for válido; senão null */
export function verifyPaymentToken(token: string): string | null {
  const match = /^(FAT-[A-Z0-9]{4,10})-([a-z0-9]{6,16})$/.exec(token);
  if (!match) return null;
  return safeEqual(match[2], sign(match[1])) ? match[1] : null;
}
