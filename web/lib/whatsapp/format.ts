import { APP_CONFIG } from "@/lib/config/app";

/** Monta mensagens em blocos; linhas vazias/false são descartadas */
export type Line = string | null | undefined | false;
export function buildMessage(...blocks: (Line | Line[])[]): string {
  return blocks
    .map((block) => (Array.isArray(block) ? block : [block]))
    .map((lines) => lines.filter((line): line is string => typeof line === "string" && line.length > 0))
    .filter((lines) => lines.length > 0)
    .map((lines) => lines.join("\n"))
    .join("\n\n");
}

export const DIVIDER = "━━━━━━━━━━━━━━━━";
export const header = (emoji: string, title: string) => [`${emoji} *${title.toUpperCase()}*`, DIVIDER];
export const footer = () => [DIVIDER, `*${APP_CONFIG.name}*`];
export const field = (emoji: string, label: string, value?: string | number | null) =>
  value === null || value === undefined || value === "" ? null : `${emoji} *${label}:* ${value}`;
export const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

/** Remove formatação do WhatsApp de textos digitados por usuários (evita "injeção" de layout) */
export function sanitizeUserText(text: string, max = 500): string {
  const clean = text.replace(/[*_~`>]/g, "").replace(/\s+\n/g, "\n").trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

export const portalLink = (path = "") => `${APP_CONFIG.url}/portal${path}`;
export const adminLink = (path: string) => `${APP_CONFIG.url}${path}`;
