import { z } from "zod";
import { cleanDigits, isValidPhone } from "@/lib/utils/masks";

export const idSchema = z.string().trim().min(1, "ID obrigatório").max(64);

export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo de ${max} caracteres`)
    .optional()
    .transform((value) => (value ? value : undefined));

export const phoneSchema = z
  .string()
  .trim()
  .refine((value) => !value || isValidPhone(value), "Telefone/WhatsApp inválido (inclua o DDD)")
  .optional()
  .transform((value) => (value ? value : undefined));

function isValidCpf(digits: string): boolean {
  if (digits.length !== 11 || /^(\d)\1+$/.test(digits)) return false;
  const calc = (length: number) => {
    let sum = 0;
    for (let index = 0; index < length; index++) sum += Number(digits[index]) * (length + 1 - index);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return calc(9) === Number(digits[9]) && calc(10) === Number(digits[10]);
}

function isValidCnpj(digits: string): boolean {
  if (digits.length !== 14 || /^(\d)\1+$/.test(digits)) return false;
  const calc = (length: number) => {
    const weights = length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = weights.reduce((acc, weight, index) => acc + Number(digits[index]) * weight, 0);
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  return calc(12) === Number(digits[12]) && calc(13) === Number(digits[13]);
}

/** CPF ou CNPJ opcional, validado pelos dígitos verificadores; salvo só com dígitos */
export const documentSchema = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? cleanDigits(value) : undefined))
  .refine(
    (digits) => !digits || isValidCpf(digits) || isValidCnpj(digits),
    "CPF ou CNPJ inválido",
  );

/** Valor em reais vindo do formulário ("1.234,56", "1234.56" ou número) */
export const moneySchema = z
  .union([z.string(), z.number()])
  .transform((value) => {
    if (typeof value === "number") return value;
    const normalized = value.trim().replace(/[R$\s]/g, "");
    const asNumber = normalized.includes(",")
      ? Number(normalized.replace(/\./g, "").replace(",", "."))
      : Number(normalized);
    return asNumber;
  })
  .refine((value) => Number.isFinite(value) && value >= 0, "Valor inválido")
  .refine((value) => value <= 1_000_000, "Valor muito alto")
  .transform((value) => Math.round(value * 100) / 100);

export const dateInputSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida");

/** Só aceita http(s) — evita javascript:, file:, etc. */
export const urlSchema = z
  .string()
  .trim()
  .max(500)
  .optional()
  .transform((value) => (value ? value : undefined))
  .refine((value) => {
    if (!value) return true;
    try {
      const parsed = new URL(value);
      return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch {
      return false;
    }
  }, "Informe um link válido começando com http:// ou https://");
