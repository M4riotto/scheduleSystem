"use server";

import { revalidatePath } from "next/cache";
import { InvoiceStatus, PaymentMethod } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-guards";
import { BusinessError, runAction } from "@/lib/actions";
import { invoiceSchema, markPaidSchema } from "@/lib/validation/schemas";
import { idSchema } from "@/lib/validation/common";
import { toUtcNoon, todayUtcNoon } from "@/lib/utils/date";
import { createInvoiceRecord, paymentService, refreshCompanyFinancialStatus } from "@/lib/services/payment/service";
import { z } from "zod";
import { cancelInvoice, notifyInvoice } from "@/lib/services/billing/service";
import { paymentShortLink } from "@/lib/services/payment/short-link";

function describeDelivery(result: { whatsapp: number; email: number; linkError: string | null }) {
  const channels = [result.whatsapp > 0 && "WhatsApp", result.email > 0 && "e-mail"].filter(Boolean).join(" e ");
  const base = channels ? `Cobrança enviada ao cliente por ${channels}.` : "Nenhum WhatsApp/e-mail do cliente recebeu a cobrança.";
  return result.linkError ? `${base} Atenção: link InfinitePay não gerado (${result.linkError}).` : base;
}

function revalidateInvoices(companyId: string) {
  revalidatePath("/faturas");
  revalidatePath(`/clientes/${companyId}`);
  revalidatePath("/painel");
}

export async function createInvoiceAction(input: unknown) {
  return runAction(
    async () => {
      await requireAdmin();
      const { sendNow, ...data } = invoiceSchema.parse(input);
      if (data.projectId) {
        const project = await prisma.project.findFirst({ where: { id: data.projectId, companyId: data.companyId } });
        if (!project) throw new BusinessError("Projeto não pertence a este cliente.");
      }
      const invoice = await createInvoiceRecord({ ...data, projectId: data.projectId ?? null });
      if (toUtcNoon(data.dueDate) < todayUtcNoon()) {
        await prisma.invoice.update({ where: { id: invoice.id }, data: { status: InvoiceStatus.OVERDUE } });
        await refreshCompanyFinancialStatus(data.companyId);
      }
      // Sem "enviar agora", a rotina da manhã envia na próxima execução
      const delivery = sendNow ? await notifyInvoice(invoice.id, { isNew: true }) : null;
      revalidateInvoices(data.companyId);
      return { id: invoice.id, code: invoice.code, delivery };
    },
    (result) => (result.delivery ? `Fatura ${result.code} criada. ${describeDelivery(result.delivery)}` : `Fatura ${result.code} criada.`),
  );
}

export async function markInvoicePaidAction(input: unknown) {
  return runAction(async () => {
    await requireAdmin();
    const data = markPaidSchema.parse(input);
    const invoice = await prisma.invoice.findUnique({ where: { id: data.invoiceId } });
    if (!invoice) throw new BusinessError("Fatura não encontrada.");
    const result = await paymentService.markAsPaid({
      invoiceId: data.invoiceId,
      method: data.method as PaymentMethod,
      paidDate: toUtcNoon(data.paidDate),
    });
    if (result.alreadyProcessed) throw new BusinessError("Esta fatura já estava paga ou cancelada.");
    revalidateInvoices(invoice.companyId);
    return null;
  }, "Pagamento registrado.");
}

export async function cancelInvoiceAction(invoiceId: unknown, replace: unknown = false) {
  return runAction(
    async () => {
      await requireAdmin();
      const id = idSchema.parse(invoiceId);
      const shouldReplace = z.boolean().parse(replace);
      const result = await cancelInvoice(id, { replace: shouldReplace }).catch((error: Error) => {
        throw new BusinessError(error.message);
      });
      revalidateInvoices(result.companyId);
      return result.replacement;
    },
    (replacement) =>
      replacement
        ? `Fatura cancelada. Nova fatura ${replacement.code}: ${describeDelivery(replacement)}`
        : "Fatura cancelada.",
  );
}

export async function getInvoiceLinkAction(invoiceId: unknown) {
  return runAction(async () => {
    await requireAdmin();
    const id = idSchema.parse(invoiceId);
    try {
      await paymentService.getCheckoutLink(id); // garante que o link oficial (com webhook) existe
    } catch (error) {
      throw new BusinessError(error instanceof Error ? error.message : "Não foi possível gerar o link.");
    }
    const invoice = await prisma.invoice.findUniqueOrThrow({ where: { id }, select: { code: true } });
    return { url: paymentShortLink(invoice.code) };
  });
}

export async function syncInvoiceAction(invoiceId: unknown) {
  return runAction(async () => {
    await requireAdmin();
    const id = idSchema.parse(invoiceId);
    const result = await paymentService.syncWithGateway(id);
    const invoice = await prisma.invoice.findUnique({ where: { id }, select: { companyId: true } });
    if (invoice) revalidateInvoices(invoice.companyId);
    return result;
  });
}

export async function resendInvoiceAction(invoiceId: unknown) {
  return runAction(async () => {
    await requireAdmin();
    const id = idSchema.parse(invoiceId);
    const invoice = await prisma.invoice.findUnique({ where: { id } });
    if (!invoice || ![InvoiceStatus.PENDING, InvoiceStatus.OVERDUE].includes(invoice.status as "PENDING" | "OVERDUE")) {
      throw new BusinessError("Só é possível reenviar faturas em aberto.");
    }
    const result = await notifyInvoice(id, { stage: "MANUAL" });
    if (result.whatsapp === 0 && result.email === 0) {
      throw new BusinessError("Nenhum WhatsApp/e-mail do cliente recebeu. Verifique os contatos, o bot e o SMTP.");
    }
    return result;
  }, (result) => describeDelivery(result));
}
