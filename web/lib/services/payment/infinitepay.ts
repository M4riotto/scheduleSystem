import "server-only";
import type { Prisma } from "@prisma/client";
import { env } from "@/lib/env";
import { APP_CONFIG } from "@/lib/config/app";

const INFINITEPAY_API = "https://api.checkout.infinitepay.io";

export interface CheckoutInput {
  orderNsu: string;
  amountInCents: number;
  description: string;
  customer: { name?: string | null; email?: string | null; phone?: string | null };
}

export interface CheckoutResult {
  checkoutUrl: string;
  rawResponse: Prisma.InputJsonObject;
}

export interface PaymentCheckResult {
  paid: boolean;
  amountInCents?: number;
  paidAmountInCents?: number;
  receiptUrl?: string;
  captureMethod?: string;
  rawResponse?: Prisma.InputJsonObject;
}

/** URLs derivadas do endereço do app quando não forem definidas no .env */
const URL_DEFAULTS = {
  INFINITEPAY_REDIRECT_URL: "/portal/faturas",
  INFINITEPAY_WEBHOOK_URL: "/api/webhooks/infinitepay",
} as const;

/** O handle não tem valor padrão de propósito: um handle errado mandaria o dinheiro para outra conta */
function required(name: "INFINITEPAY_HANDLE" | "INFINITEPAY_REDIRECT_URL" | "INFINITEPAY_WEBHOOK_URL"): string {
  const value =
    env()[name]?.trim() || (name in URL_DEFAULTS ? `${APP_CONFIG.url}${URL_DEFAULTS[name as keyof typeof URL_DEFAULTS]}` : "");
  if (!value) throw new Error(`Configuração de pagamento ausente: defina ${name} no .env.`);
  return value;
}

function webhookUrlWithSecret(): string {
  const url = new URL(required("INFINITEPAY_WEBHOOK_URL"));
  const secret = env().INFINITEPAY_WEBHOOK_SECRET.trim();
  if (!secret) throw new Error("Defina INFINITEPAY_WEBHOOK_SECRET no .env.");
  url.searchParams.set("secret", secret);
  return url.toString();
}

export const infinitePay = {
  async createCheckoutLink(input: CheckoutInput): Promise<CheckoutResult> {
    const customer: Record<string, string> = {};
    if (input.customer.name?.trim()) customer.name = input.customer.name.trim();
    if (input.customer.email?.trim()) customer.email = input.customer.email.trim();
    const phone = input.customer.phone?.replace(/\D/g, "");
    if (phone) customer.phone_number = phone;

    const payload: Record<string, unknown> = {
      handle: required("INFINITEPAY_HANDLE"),
      redirect_url: required("INFINITEPAY_REDIRECT_URL"),
      webhook_url: webhookUrlWithSecret(),
      order_nsu: input.orderNsu,
      items: [{ description: input.description.slice(0, 120), price: input.amountInCents, quantity: 1 }],
    };
    if (Object.keys(customer).length > 0) payload.customer = customer;

    // Só aceitamos o link oficial gerado pela API (com webhook para baixa automática)
    const response = await fetch(`${INFINITEPAY_API}/links`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      console.error(`[InfinitePay] Link recusado (${response.status}): ${text.slice(0, 300)}`);
      throw new Error("Não foi possível gerar o link de pagamento agora.");
    }
    const data = await response.json();
    const checkoutUrl: string | undefined = data.url || data.checkout_url;
    if (!checkoutUrl) throw new Error("A InfinitePay não retornou a URL do pagamento.");
    return { checkoutUrl, rawResponse: data };
  },

  /** Confirma direto na InfinitePay (payment_check). Nunca confiamos só no webhook. */
  async checkPayment(input: { orderNsu: string; transactionNsu?: string; slug?: string }): Promise<PaymentCheckResult> {
    try {
      const body: Record<string, string> = { handle: required("INFINITEPAY_HANDLE"), order_nsu: input.orderNsu };
      if (input.transactionNsu) body.transaction_nsu = input.transactionNsu;
      if (input.slug) body.slug = input.slug;

      const response = await fetch(`${INFINITEPAY_API}/payment_check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) return { paid: false, rawResponse: { status: response.status } };
      const data = await response.json();
      return {
        paid: data.success !== false && data.paid === true,
        amountInCents: typeof data.amount === "number" ? data.amount : undefined,
        paidAmountInCents: typeof data.paid_amount === "number" ? data.paid_amount : undefined,
        receiptUrl: typeof data.receipt_url === "string" ? data.receipt_url : undefined,
        captureMethod: data.capture_method || data.payment_method,
        rawResponse: data,
      };
    } catch (error) {
      console.error("[InfinitePay] payment_check falhou:", error);
      return { paid: false };
    }
  },
};
