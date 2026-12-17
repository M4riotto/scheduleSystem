import { prisma } from "@/lib/prisma";
import { pageRequireAdmin } from "@/lib/auth-guards";
import { env, billingReminderDays } from "@/lib/env";
import { formatDateTime } from "@/lib/utils/format";
import { PageHeading, Section } from "@/app/_components/shared/ui-bits";
import { Badge } from "@/app/_components/ui/badge";
import { RunJobButton } from "./run-job-button";

export const metadata = { title: "Automações" };

const JOBS = [
  { id: "daily", name: "Rotina da manhã", description: "Gera faturas, marca vencidas, envia a régua de cobrança, suspende inadimplentes e manda o resumo do dia." },
  { id: "monitor", name: "Monitoramento", description: "Verifica os links dos projetos e avisa quedas/retornos." },
  { id: "sla", name: "Prazo de atendimento", description: "Avisa chamados sem resposta perto do prazo ou atrasados." },
] as const;

export default async function AutomationsPage() {
  await pageRequireAdmin();
  const config = env();
  const runs = await prisma.cronRun.findMany({ orderBy: { startedAt: "desc" }, take: 30 });
  const schedule: Record<string, string> = { daily: config.CRON_DAILY, monitor: config.CRON_MONITOR, sla: config.CRON_SLA };

  return (
    <>
      <PageHeading title="Automações" description="Rotinas agendadas. Na Vercel, quem dispara é o cron-dispatcher (Discloud)." />
      <div className="flex flex-wrap gap-2 text-sm">
        <Badge variant={config.ENABLE_INTERNAL_CRON ? "success" : "secondary"}>
          Agendador interno: {config.ENABLE_INTERNAL_CRON ? "ATIVO (ENABLE_INTERNAL_CRON=true)" : "desligado — cron-dispatcher"}
        </Badge>
        <Badge variant="outline">Régua: {billingReminderDays().map((day) => (day === 0 ? "D0" : day < 0 ? `D${day}` : `D+${day}`)).join(", ")}</Badge>
        <Badge variant="outline">Suspensão após {config.BILLING_SUSPEND_AFTER_DAYS} dias</Badge>
        <Badge variant="outline">Faturas geradas {config.BILLING_GENERATE_DAYS_BEFORE} dias antes</Badge>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {JOBS.map((job) => {
          const last = runs.find((run) => run.job === job.id);
          return (
            <div key={job.id} className="space-y-2 rounded-2xl border border-border bg-card p-4">
              <p className="font-medium">{job.name}</p>
              <p className="text-xs text-muted-foreground">{job.description}</p>
              <p className="font-mono text-xs">{schedule[job.id]} <span className="text-muted-foreground">(se interno)</span></p>
              <p className="text-xs text-muted-foreground">
                Última: {last ? `${formatDateTime(last.startedAt)} · ${last.success ? "ok" : "falhou"}` : "nunca"}
              </p>
              <RunJobButton job={job.id} />
            </div>
          );
        })}
      </div>

      <Section title="Histórico">
        <div className="divide-y divide-border text-sm">
          {runs.length === 0 && <p className="text-muted-foreground">Nenhuma execução ainda.</p>}
          {runs.map((run) => (
            <details key={run.id} className="py-2">
              <summary className="flex cursor-pointer flex-wrap items-center gap-2">
                <Badge variant={run.success ? "success" : "destructive"}>{run.success ? "ok" : "erro"}</Badge>
                <span className="font-mono text-xs">{run.job}</span>
                <span className="text-xs text-muted-foreground">{formatDateTime(run.startedAt)}</span>
              </summary>
              <pre className="mt-2 overflow-x-auto rounded-xl bg-muted/40 p-3 text-[11px]">{JSON.stringify(run.summary, null, 2)}</pre>
            </details>
          ))}
        </div>
      </Section>
    </>
  );
}
