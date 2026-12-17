import "server-only";
import { CronJob } from "cron";
import { env } from "@/lib/env";
import { runDailyJob, runMonitorJob, runSlaJob } from "./jobs";

/**
 * Agendador INTERNO (opcional).
 * ENABLE_INTERNAL_CRON=true  -> roda dentro do processo Next (dev local ou servidor próprio).
 * ENABLE_INTERNAL_CRON=false -> não agenda nada; o cron-dispatcher chama /api/cron/trigger.
 * Na Vercel (serverless) use SEMPRE false: não existe processo contínuo para manter o agendador.
 */
let started = false;

export function startInternalCron() {
  if (started) return;
  const config = env();
  if (!config.ENABLE_INTERNAL_CRON) return;
  started = true;

  const timezone = "America/Sao_Paulo";
  new CronJob(config.CRON_DAILY, () => void runDailyJob(), null, true, timezone);
  new CronJob(config.CRON_MONITOR, () => void runMonitorJob(), null, true, timezone);
  new CronJob(config.CRON_SLA, () => void runSlaJob(), null, true, timezone);

  console.log("🕒 [cron] Agendador interno ativo:");
  console.log(`   • daily   ${config.CRON_DAILY}`);
  console.log(`   • monitor ${config.CRON_MONITOR}`);
  console.log(`   • sla     ${config.CRON_SLA}`);
}
