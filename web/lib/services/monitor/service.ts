import "server-only";
import { MonitorState, ProjectStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";
import { notifyMonitorChange } from "@/lib/whatsapp/messages";
import { addDays } from "@/lib/utils/date";

interface CheckResult {
  isUp: boolean;
  httpStatus: number | null;
  responseMs: number | null;
  error: string | null;
}

/** Bloqueia monitoramento de endereços internos (evita SSRF via link cadastrado) */
function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return true;
  if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
  if (host === "::1" || host.startsWith("[")) return true;
  return false;
}

export async function checkUrl(url: string): Promise<CheckResult> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { isUp: false, httpStatus: null, responseMs: null, error: "Link inválido" };
  }
  if (!["http:", "https:"].includes(parsed.protocol) || isBlockedHost(parsed.hostname)) {
    return { isUp: false, httpStatus: null, responseMs: null, error: "Endereço não permitido" };
  }

  const startedAt = Date.now();
  try {
    const response = await fetch(parsed.toString(), {
      method: "GET",
      redirect: "follow",
      cache: "no-store",
      headers: { "User-Agent": "ClientDesk-Monitor/1.0" },
      signal: AbortSignal.timeout(env().MONITOR_TIMEOUT_MS),
    });
    // Não baixa o corpo inteiro
    response.body?.cancel().catch(() => {});
    const responseMs = Date.now() - startedAt;
    const isUp = response.status < 500;
    return { isUp, httpStatus: response.status, responseMs, error: isUp ? null : `HTTP ${response.status}` };
  } catch (error) {
    const isTimeout = error instanceof Error && error.name === "TimeoutError";
    return {
      isUp: false,
      httpStatus: null,
      responseMs: Date.now() - startedAt,
      error: isTimeout ? "Tempo esgotado" : "Falha de conexão",
    };
  }
}

/** Verifica um projeto, grava o histórico e avisa no WhatsApp quando o estado muda */
export async function checkProject(projectId: string) {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project?.url) return null;

  const result = await checkUrl(project.url);
  const failsToAlert = Math.max(1, env().MONITOR_FAILS_TO_ALERT);
  const failCount = result.isUp ? 0 : project.monitorFailCount + 1;

  let newState: MonitorState = project.monitorState;
  if (result.isUp) newState = MonitorState.UP;
  else if (failCount >= failsToAlert) newState = MonitorState.DOWN;

  await prisma.$transaction([
    prisma.monitorCheck.create({
      data: {
        projectId,
        isUp: result.isUp,
        httpStatus: result.httpStatus,
        responseMs: result.responseMs,
        error: result.error,
      },
    }),
    prisma.project.update({
      where: { id: projectId },
      data: {
        monitorState: newState,
        monitorFailCount: failCount,
        monitorLastCheckAt: new Date(),
        monitorLastStatus: result.httpStatus,
        monitorLastMs: result.responseMs,
        monitorDownSince:
          newState === MonitorState.DOWN ? project.monitorDownSince ?? new Date() : null,
      },
    }),
  ]);

  const wentDown = newState === MonitorState.DOWN && project.monitorState !== MonitorState.DOWN;
  const cameBack = newState === MonitorState.UP && project.monitorState === MonitorState.DOWN;
  if (wentDown) await notifyMonitorChange(projectId, false, result.error || "Sem resposta");
  if (cameBack) {
    const downMinutes = project.monitorDownSince
      ? Math.round((Date.now() - project.monitorDownSince.getTime()) / 60000)
      : null;
    await notifyMonitorChange(projectId, true, downMinutes !== null ? `Ficou fora por ~${downMinutes} min` : "Normalizado");
  }
  return { ...result, state: newState };
}

export async function runMonitorChecks() {
  const projects = await prisma.project.findMany({
    where: {
      monitorEnabled: true,
      url: { not: null },
      status: { in: [ProjectStatus.ACTIVE, ProjectStatus.PAUSED] },
    },
    select: { id: true },
  });

  // Verifica em lotes de 5 em paralelo para não estourar o tempo da função
  let up = 0;
  let down = 0;
  for (let index = 0; index < projects.length; index += 5) {
    const batch = projects.slice(index, index + 5);
    const results = await Promise.all(batch.map((project) => checkProject(project.id).catch(() => null)));
    for (const result of results) {
      if (result?.isUp) up++;
      else if (result) down++;
    }
  }
  return { checked: projects.length, up, down };
}

export async function cleanupOldChecks() {
  const limit = addDays(new Date(), -env().MONITOR_KEEP_DAYS);
  const deleted = await prisma.monitorCheck.deleteMany({ where: { checkedAt: { lt: limit } } });
  return { deleted: deleted.count };
}
