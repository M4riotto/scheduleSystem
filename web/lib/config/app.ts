/**
 * Branding do sistema (whitelabel) — 100% via .env.
 * Somente variáveis NEXT_PUBLIC_ aqui: este arquivo também roda no navegador.
 */
export const APP_CONFIG = {
  name: process.env.NEXT_PUBLIC_APP_NAME || "ClientDesk",
  shortName: process.env.NEXT_PUBLIC_APP_SHORT_NAME || "ClientDesk",
  tagline: process.env.NEXT_PUBLIC_APP_TAGLINE || "Gestão de clientes, projetos e cobranças",
  description:
    process.env.NEXT_PUBLIC_APP_DESCRIPTION ||
    "Clientes, projetos, contratos com assinatura eletrônica, faturas e chamados em um só lugar.",
  url: (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, ""),
  supportPhone: process.env.NEXT_PUBLIC_APP_SUPPORT_PHONE || "",
  supportEmail: process.env.NEXT_PUBLIC_APP_SUPPORT_EMAIL || "",
} as const;

export const PORTAL_PATH = "/portal";
export const ADMIN_HOME_PATH = "/painel";
