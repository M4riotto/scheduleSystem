import "server-only";
import { env } from "@/lib/env";
import { normalizePhoneForDatabase, isValidPhone } from "@/lib/utils/masks";

export interface WhatsappStatus {
  online: boolean;
  ready: boolean;
  qrDataUrl: string | null;
  phone: string | null;
  error?: string;
}

export interface WhatsappSendResult {
  success: boolean;
  error?: string;
}

async function botFetch(path: string, init?: RequestInit & { timeoutMs?: number }) {
  const { WHATSAPP_BOT_URL, WHATSAPP_SECRET_TOKEN } = env();
  return fetch(`${WHATSAPP_BOT_URL.replace(/\/+$/, "")}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "X-API-KEY": WHATSAPP_SECRET_TOKEN,
      ...(init?.headers || {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(init?.timeoutMs ?? 15_000),
  });
}

export const whatsappClient = {
  async getStatus(): Promise<WhatsappStatus> {
    try {
      const response = await botFetch("/api/status", { method: "GET", timeoutMs: 4000 });
      if (!response.ok) {
        return { online: false, ready: false, qrDataUrl: null, phone: null, error: `HTTP ${response.status}` };
      }
      const data = await response.json();
      return {
        online: true,
        ready: Boolean(data.ready),
        qrDataUrl: typeof data.qrDataUrl === "string" ? data.qrDataUrl : null,
        phone: typeof data.phone === "string" ? data.phone : null,
      };
    } catch {
      return { online: false, ready: false, qrDataUrl: null, phone: null, error: "Bot fora do ar" };
    }
  },

  async send(phone: string | null | undefined, message: string): Promise<WhatsappSendResult> {
    if (!phone || !isValidPhone(phone)) return { success: false, error: "Telefone inválido" };
    try {
      const response = await botFetch("/api/send", {
        method: "POST",
        body: JSON.stringify({ phone: normalizePhoneForDatabase(phone), message }),
      });
      const data = await response.json().catch(() => ({}));
      return response.ok && data.success
        ? { success: true }
        : { success: false, error: data.error || `HTTP ${response.status}` };
    } catch {
      return { success: false, error: "Bot do WhatsApp indisponível" };
    }
  },

  async reset(): Promise<WhatsappSendResult> {
    try {
      const response = await botFetch("/api/reset", { method: "POST", body: "{}" });
      return { success: response.ok };
    } catch {
      return { success: false, error: "Bot do WhatsApp indisponível" };
    }
  },
};

/** Envia para o número do administrador (ADMIN_WHATSAPP) */
export function notifyAdmin(message: string): Promise<WhatsappSendResult> {
  return whatsappClient.send(env().ADMIN_WHATSAPP, message);
}
