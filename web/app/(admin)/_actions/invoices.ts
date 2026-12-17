"use server";

import { revalidatePath } from "next/cache";
import { InvoiceStatus, PaymentMethod } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-guards";
import { BusinessError, runAction } from "@/lib/actions";
import { invoiceSchema, markPaidSchema } from "@/lib/validation/schemas";
import { idSchema } from "@/lib/validation/common";
import { toUtcNoon, todayUtcNoon, diffInDays } from "@/lib/utils/date";
import { createInvoiceRecord, paymentService, refreshCompanyFinancialStatus } from "@/lib/services/payment/service";
import { sendInvoiceReminder } from "@/lib/whatsapp/messages";

function revalidateInvoices(companyId: string) {
  revalidatePath("/faturas");
  revalidatePath(`/clientes/${companyId}`);
  revalidatePath("/painel");
}

export async function createInvoiceAction(input: unknown) {
  return runAction(async () => {
    await requireAdmin();
    const data = invoiceSchema.parse(input);
    if (data.projectId) {
      const project = await prisma.project.findFirst({ where: { id: data.projectId, companyId: data.companyId } });
      if (!project) throw new BusinessError("Projeto não pertence a este cliente.");
    }
    const invoice = await createInvoiceRecord({ ...data, projectId: data.projectId ?? null });
    if (toUtcNoon(data.dueDate) < todayUtcNoon()) {
      await prisma.invoice.update({ where: { id: invoice.id }, data: { status: InvoiceStatus.OVERDUE } });
      await refreshCompanyFinancialStatus(data.companyId);
    }
    revalidateInvoices(data.companyId);
    return { id: invoice.id, code: invoice.code };
  }, "Fatura criada.");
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

export async function cancelInvoiceAction(invoiceId: unknown) {
  return runAction(async () => {
    await requireAdmin();
    const id = idSchema.parse(invoiceId);
    const invoice = await prisma.invoice.findUnique({ where: { id } });
    if (!invoice) throw new BusinessError("Fatura não encontrada.");
    if (invoice.status === InvoiceStatus.PAID) throw new BusinessError("Faturas pagas não podem ser canceladas.");
    await prisma.invoice.update({ where: { id }, data: { status: InvoiceStatus.CANCELLED } });
    await refreshCompanyFinancialStatus(invoice.companyId);
    revalidateInvoices(invoice.companyId);
    return null;
  }, "Fatura cancelada.");
}

export async function getInvoiceLinkAction(invoiceId: unknown) {
  return runAction(async () => {
    await requireAdmin();
    const id = idSchema.parse(invoiceId);
    return { url: await paymentService.getCheckoutLink(id) };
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
    const link = await paymentService.getCheckoutLinkOrNull(id);
    const sent = await sendInvoiceReminder(id, diffInDays(invoice.dueDate, todayUtcNoon()), link);
    if (sent === 0) throw new BusinessError("Nenhum contato recebeu (verifique os WhatsApps cadastrados e o bot).");
    return { sent };
  }, "Cobrança enviada no WhatsApp.");
}
