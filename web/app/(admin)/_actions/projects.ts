"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-guards";
import { BusinessError, runAction } from "@/lib/actions";
import { projectSchema } from "@/lib/validation/schemas";
import { idSchema } from "@/lib/validation/common";
import { generateCode } from "@/lib/utils/codes";
import { createWithUniqueCode } from "@/lib/utils/unique";
import { toUtcNoon } from "@/lib/utils/date";
import { checkProject } from "@/lib/services/monitor/service";
import { refreshCompanyFinancialStatus } from "@/lib/services/payment/service";
import { generateNextInvoice, notifyInvoice } from "@/lib/services/billing/service";

function revalidateProjects(companyId: string) {
  revalidatePath("/projetos");
  revalidatePath(`/clientes/${companyId}`);
  revalidatePath("/monitoramento");
}

function toProjectData(data: ReturnType<typeof projectSchema.parse>) {
  return {
    companyId: data.companyId,
    name: data.name,
    url: data.url ?? null,
    description: data.description ?? null,
    amount: data.amount,
    billingCycle: data.billingCycle,
    dueDay: data.dueDay,
    startDate: toUtcNoon(data.startDate),
    endDate: data.endDate ? toUtcNoon(data.endDate) : null,
    status: data.status,
    slaHours: data.slaHours ?? null,
    monitorEnabled: data.monitorEnabled && Boolean(data.url),
    monitorNotifyClient: data.monitorNotifyClient,
  };
}

export async function createProjectAction(input: unknown) {
  return runAction(async () => {
    await requireAdmin();
    const data = projectSchema.parse(input);
    const company = await prisma.company.findUnique({ where: { id: data.companyId }, select: { id: true } });
    if (!company) throw new BusinessError("Cliente não encontrado.");

    const project = await createWithUniqueCode(() =>
      prisma.project.create({
        data: {
          ...toProjectData(data),
          code: generateCode("PRJ"),
          // A primeira fatura é gerada pela rotina diária com a antecedência configurada
          nextDueDate: toUtcNoon(data.firstDueDate),
        },
      }),
    );

    // Primeira fatura agora (com link InfinitePay enviado ao cliente), sem esperar a rotina da manhã
    let invoice: { code: string; whatsapp: number; email: number; linkError: string | null } | null = null;
    if (data.generateNow && data.status === "ACTIVE" && data.amount > 0) {
      const generated = await generateNextInvoice(project.id);
      if (generated.invoiceId) {
        const sent = await notifyInvoice(generated.invoiceId, { isNew: true });
        const created = await prisma.invoice.findUniqueOrThrow({ where: { id: generated.invoiceId }, select: { code: true } });
        invoice = { code: created.code, whatsapp: sent.whatsapp, email: sent.email, linkError: sent.linkError };
        await refreshCompanyFinancialStatus(data.companyId);
        revalidatePath("/faturas");
      }
    }
    revalidateProjects(data.companyId);
    return { id: project.id, invoice };
  }, (result) => {
    if (!result.invoice) return "Projeto cadastrado.";
    const channels = [result.invoice.whatsapp > 0 && "WhatsApp", result.invoice.email > 0 && "e-mail"].filter(Boolean).join(" e ");
    const delivery = channels ? `enviada ao cliente por ${channels}` : "criada, mas o envio falhou (a rotina tenta de novo amanhã)";
    return `Projeto cadastrado. Fatura ${result.invoice.code} ${delivery}.${result.invoice.linkError ? ` Link InfinitePay: ${result.invoice.linkError}` : ""}`;
  });
}

export async function updateProjectAction(projectId: unknown, input: unknown) {
  return runAction(async () => {
    await requireAdmin();
    const id = idSchema.parse(projectId);
    const data = projectSchema.parse(input);
    const existing = await prisma.project.findUnique({ where: { id } });
    if (!existing) throw new BusinessError("Projeto não encontrado.");

    await prisma.project.update({
      where: { id },
      data: { ...toProjectData(data), nextDueDate: toUtcNoon(data.firstDueDate) },
    });
    if (existing.status === "SUSPENDED" && data.status === "ACTIVE") {
      await refreshCompanyFinancialStatus(existing.companyId);
    }
    revalidateProjects(data.companyId);
    return null;
  }, "Projeto atualizado.");
}

export async function deleteProjectAction(projectId: unknown) {
  return runAction(async () => {
    await requireAdmin();
    const id = idSchema.parse(projectId);
    const project = await prisma.project.findUnique({
      where: { id },
      include: { _count: { select: { invoices: { where: { status: "PAID" } } } } },
    });
    if (!project) throw new BusinessError("Projeto não encontrado.");
    if (project._count.invoices > 0) {
      throw new BusinessError("O projeto tem faturas pagas. Marque como Cancelado em vez de excluir.");
    }
    await prisma.project.delete({ where: { id } });
    revalidateProjects(project.companyId);
    return null;
  }, "Projeto excluído.");
}

export async function checkProjectNowAction(projectId: unknown) {
  return runAction(async () => {
    await requireAdmin();
    const id = idSchema.parse(projectId);
    const result = await checkProject(id);
    if (!result) throw new BusinessError("Projeto sem link para monitorar.");
    revalidatePath("/monitoramento");
    return result;
  });
}
