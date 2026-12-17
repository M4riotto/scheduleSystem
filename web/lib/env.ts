import "server-only";
import { z } from "zod";

/**
 * Variáveis de ambiente do servidor validadas com Zod.
 * A validação é preguiçosa (na primeira leitura) para não quebrar o build
 * quando o .env ainda não está presente na máquina de build.
 */
const booleanFromEnv = z
  .string()
  .optional()
  .transform((value) => value?.trim().toLowerCase() === "true");

const intFromEnv = (fallback: number) =>
  z
    .string()
    .optional()
    .transform((value) => {
      const parsed = Number.parseInt(value ?? "", 10);
      return Number.isFinite(parsed) ? parsed : fallback;
    });

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL é obrigatório"),
  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET precisa ter ao menos 32 caracteres"),

  // Token usado pelo cron-dispatcher para chamar /api/cron/trigger (header X-API-KEY)
  CRON_SECRET_TOKEN: z.string().min(24, "CRON_SECRET_TOKEN precisa ter ao menos 24 caracteres"),

  // Agendador interno: true = roda dentro do Next (local / servidor próprio); false = cron-dispatcher
  ENABLE_INTERNAL_CRON: booleanFromEnv,
  CRON_DAILY: z.string().default("0 7 * * *"),
  CRON_MONITOR: z.string().default("*/5 * * * *"),
  CRON_SLA: z.string().default("0 * * * *"),

  // WhatsApp bot
  WHATSAPP_BOT_URL: z.string().url().default("http://localhost:8080"),
  WHATSAPP_SECRET_TOKEN: z.string().min(24, "WHATSAPP_SECRET_TOKEN precisa ter ao menos 24 caracteres"),
  ADMIN_WHATSAPP: z.string().optional().default(""),

  // InfinitePay
  INFINITEPAY_HANDLE: z.string().optional().default(""),
  INFINITEPAY_REDIRECT_URL: z.string().optional().default(""),
  INFINITEPAY_WEBHOOK_URL: z.string().optional().default(""),
  INFINITEPAY_WEBHOOK_SECRET: z.string().optional().default(""),

  // Cloudinary
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(""),
  CLOUDINARY_API_KEY: z.string().optional().default(""),
  CLOUDINARY_API_SECRET: z.string().optional().default(""),
  CLOUDINARY_ROOT_FOLDER: z.string().default("clientdesk"),

  // SMTP
  SMTP_HOST: z.string().optional().default(""),
  SMTP_PORT: intFromEnv(465),
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASS: z.string().optional().default(""),
  SMTP_FROM: z.string().optional().default(""),

  // Régua de cobrança
  BILLING_GENERATE_DAYS_BEFORE: intFromEnv(7),
  BILLING_REMINDER_DAYS: z.string().default("-3,0,1,5"),
  BILLING_SUSPEND_AFTER_DAYS: intFromEnv(10),
  CONTRACT_RENEWAL_ALERT_DAYS: intFromEnv(30),

  // Prazo de atendimento (primeira resposta), em horas, por prioridade
  SLA_HOURS_URGENT: intFromEnv(4),
  SLA_HOURS_HIGH: intFromEnv(8),
  SLA_HOURS_NORMAL: intFromEnv(24),
  SLA_HOURS_LOW: intFromEnv(48),

  // Monitoramento
  MONITOR_TIMEOUT_MS: intFromEnv(10000),
  MONITOR_FAILS_TO_ALERT: intFromEnv(2),
  MONITOR_KEEP_DAYS: intFromEnv(30),

  // Assinatura
  SIGNATURE_REQUIRE_OTP: z
    .string()
    .optional()
    .transform((value) => value?.trim().toLowerCase() !== "false"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedEnv: ServerEnv | null = null;

export function env(): ServerEnv {
  if (cachedEnv) return cachedEnv;

  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `  • ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Variáveis de ambiente inválidas:\n${issues}`);
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}

/** Lista de dias da régua de cobrança, ex.: "-3,0,1,5" => [-3, 0, 1, 5] */
export function billingReminderDays(): number[] {
  return env()
    .BILLING_REMINDER_DAYS.split(",")
    .map((value) => Number.parseInt(value.trim(), 10))
    .filter((value) => Number.isFinite(value));
}
