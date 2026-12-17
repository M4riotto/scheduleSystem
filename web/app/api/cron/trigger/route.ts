import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { env } from "@/lib/env";
import { safeEqual } from "@/lib/utils/codes";
import { prisma } from "@/lib/prisma";
import { CRON_JOBS, runJob, type CronJobName } from "@/lib/cron/jobs";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Endpoint chamado pelo cron-dispatcher (Discloud).
 * Autenticação: header X-API-KEY = CRON_SECRET_TOKEN (comparação em tempo constante).
 * O token NÃO é aceito na query string (ficaria gravado em logs de acesso).
 *
 *   GET  /api/cron/trigger            -> últimas execuções
 *   POST /api/cron/trigger?job=daily  -> executa (daily | monitor | sla | all); &force=1 ignora a trava
 */
function isAuthorized(request: NextRequest): boolean {
  return safeEqual(request.headers.get("x-api-key")?.trim() || "", env().CRON_SECRET_TOKEN);
}

const jobSchema = z.enum(["daily", "monitor", "sla", "all"]);

export async function GET(request: NextRequest) {
  if (!isAuthorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const runs = await prisma.cronRun.findMany({ orderBy: { startedAt: "desc" }, take: 20 });
  return NextResponse.json({ internalCron: env().ENABLE_INTERNAL_CRON, runs });
}

export async function POST(request: NextRequest) {
  if (!isAuthorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = jobSchema.safeParse(request.nextUrl.searchParams.get("job") || "all");
  if (!parsed.success) return NextResponse.json({ error: "Job inválido" }, { status: 400 });

  const jobs: CronJobName[] = parsed.data === "all" ? CRON_JOBS : [parsed.data];
  const results: Record<string, unknown> = {};
  // ?force=1 ignora a trava anti-duplicidade (útil em testes manuais)
  const force = request.nextUrl.searchParams.get("force") === "1";
  for (const job of jobs) results[job] = await runJob(job, force);

  const failed = Object.values(results).some(
    (result) => typeof result === "object" && result !== null && "error" in result,
  );
  return NextResponse.json({ message: `Jobs executados: ${jobs.join(", ")}`, results }, { status: failed ? 500 : 200 });
}
