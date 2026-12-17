"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth-guards";
import { BusinessError, runAction } from "@/lib/actions";
import { whatsappClient } from "@/lib/whatsapp/client";
import { runJob } from "@/lib/cron/jobs";

export async function getWhatsappStatusAction() {
  return runAction(async () => {
    await requireAdmin();
    return whatsappClient.getStatus();
  });
}

export async function resetWhatsappAction() {
  return runAction(async () => {
    await requireAdmin();
    const result = await whatsappClient.reset();
    if (!result.success) throw new BusinessError(result.error || "Falha ao reiniciar o bot.");
    return null;
  }, "Sessão reiniciada. Aguarde o novo QR Code.");
}

export async function sendWhatsappTestAction(phone: unknown) {
  return runAction(async () => {
    await requireAdmin();
    const parsedPhone = z.string().trim().min(10).max(20).parse(phone);
    const result = await whatsappClient.send(parsedPhone, "✅ Teste de envio do sistema. Está tudo funcionando!");
    if (!result.success) throw new BusinessError(result.error || "Falha no envio.");
    return null;
  }, "Mensagem de teste enviada.");
}

export async function runJobNowAction(job: unknown) {
  return runAction(async () => {
    await requireAdmin();
    const parsed = z.enum(["daily", "monitor", "sla"]).parse(job);
    const result = await runJob(parsed, true);
    revalidatePath("/automacoes");
    return result;
  }, "Rotina executada.");
}
