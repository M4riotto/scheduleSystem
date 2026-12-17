export async function register() {
  process.env.TZ = "America/Sao_Paulo";

  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.ENABLE_INTERNAL_CRON === "true") {
    const { startInternalCron } = await import("@/lib/cron/scheduler");
    startInternalCron();
  }
}
