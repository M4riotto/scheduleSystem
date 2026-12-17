import { prisma } from "@/lib/prisma";
import { pageRequireAdmin } from "@/lib/auth-guards";
import { getCompanyOptions } from "@/lib/queries";
import { formatDateTime, relativeHours } from "@/lib/utils/format";
import { EmptyState, PageHeading } from "@/app/_components/shared/ui-bits";
import { MonitorDot } from "../_components/monitor-dot";
import { ProjectActions } from "../_components/rows/project-actions";
import { toDateInputValue } from "@/lib/utils/date";
import { cn } from "@/lib/utils";

export const metadata = { title: "Monitoramento" };

function hoursAgo(hours: number) {
  return new Date(Date.now() - hours * 3_600_000);
}

export default async function MonitorPage() {
  await pageRequireAdmin();
  const since = hoursAgo(24);
  const [projects, companies] = await Promise.all([
    prisma.project.findMany({
      where: { monitorEnabled: true, url: { not: null } },
      include: {
        company: { select: { name: true } },
        checks: { where: { checkedAt: { gte: since } }, orderBy: { checkedAt: "desc" }, take: 288, select: { isUp: true, checkedAt: true, responseMs: true } },
      },
      orderBy: [{ monitorState: "asc" }, { name: "asc" }],
    }),
    getCompanyOptions(),
  ]);

  return (
    <>
      <PageHeading title="Monitoramento" description="Verificação periódica dos links dos projetos. Quedas e retornos são avisados no WhatsApp." />
      {projects.length === 0 ? (
        <EmptyState title="Nenhum link monitorado" description="Ative 'Monitorar o link' no cadastro do projeto." />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {projects.map((project) => {
            const total = project.checks.length;
            const upCount = project.checks.filter((check) => check.isUp).length;
            const uptime = total ? ((upCount / total) * 100).toFixed(2) : "-";
            const avgMs = total ? Math.round(project.checks.reduce((sum, check) => sum + (check.responseMs ?? 0), 0) / total) : null;
            const bars = [...project.checks].reverse().slice(-60);
            return (
              <div key={project.id} className={cn("rounded-2xl border bg-card p-4", project.monitorState === "DOWN" ? "border-destructive/40" : "border-border")}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 font-medium"><MonitorDot state={project.monitorState} /> {project.name}</p>
                    <p className="text-xs text-muted-foreground">{project.company.name}</p>
                    <a href={project.url!} target="_blank" rel="noopener noreferrer" className="block truncate text-xs text-primary hover:underline">{project.url}</a>
                  </div>
                  <ProjectActions
                    companies={companies}
                    project={{
                      id: project.id, companyId: project.companyId, name: project.name, url: project.url ?? "",
                      description: project.description ?? "", amount: Number(project.amount).toFixed(2), billingCycle: project.billingCycle,
                      dueDay: project.dueDay, startDate: toDateInputValue(project.startDate), endDate: toDateInputValue(project.endDate),
                      firstDueDate: toDateInputValue(project.nextDueDate ?? project.startDate), status: project.status,
                      slaHours: project.slaHours ?? "", monitorEnabled: project.monitorEnabled, monitorNotifyClient: project.monitorNotifyClient,
                    }}
                  />
                </div>
                <div className="mt-3 flex h-8 items-end gap-[2px]" aria-label="Últimas verificações">
                  {bars.length === 0 ? <span className="text-xs text-muted-foreground">Sem verificações nas últimas 24h</span> :
                    bars.map((check, index) => (
                      <span key={index} title={`${formatDateTime(check.checkedAt)} · ${check.responseMs ?? "-"}ms`}
                        className={cn("h-full flex-1 rounded-sm", check.isUp ? "bg-success/70" : "bg-destructive")} />
                    ))}
                </div>
                <div className="mt-2 flex flex-wrap gap-x-4 text-xs text-muted-foreground">
                  <span>Disponibilidade 24h: <strong className="text-foreground">{uptime}%</strong></span>
                  <span>Resposta média: <strong className="text-foreground">{avgMs !== null ? `${avgMs}ms` : "-"}</strong></span>
                  <span>Última: {project.monitorLastCheckAt ? relativeHours(project.monitorLastCheckAt) : "-"}</span>
                  {project.monitorState === "DOWN" && project.monitorDownSince && (
                    <span className="font-semibold text-destructive">Fora do ar {relativeHours(project.monitorDownSince)}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
