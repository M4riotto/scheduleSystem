import "server-only";
import { InvoiceStatus, PaymentMethod, ProjectStatus, CompanyStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { infinitePay } from "./infinitepay";
import { generateCode } from "@/lib/utils/codes";
import { toUtcNoon } from "@/lib/utils/date";
import { createWithUniqueCode } from "@/lib/utils/unique";
import { sendPaymentConfirmation } from "@/lib/whatsapp/messages";

function isOfficialLink(invoice: { checkoutUrl: string | null; chargeId: string | null; gatewayResponse: unknown }) {
  if (!invoice.checkoutUrl || !invoice.chargeId) return false;
  const raw = invoice.gatewayResponse as Record<string, unknown> | null;
  const apiUrl = raw?.url || raw?.checkout_url;
  return typeof apiUrl === "string" && apiUrl === invoice.checkoutUrl;
}

function resolveMethod(captureMethod?: string): PaymentMethod {
  const normalized = (captureMethod || "").toLowerCase();
  if (/(card|credit|credito|debit|debito)/.test(normalized)) return PaymentMethod.CREDIT_CARD;
  if (normalized.includes("boleto")) return PaymentMethod.BOLETO;
  return PaymentMethod.PIX;
}

/** Recalcula o status do cliente e reativa projetos suspensos quando não há mais atraso */
export async function refreshCompanyFinancialStatus(companyId: string) {
  const overdueCount = await prisma.invoice.count({
    where: { companyId, status: InvoiceStatus.OVERDUE },
  });
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { status: true } });
  if (!company || company.status === CompanyStatus.INACTIVE) return;

  if (overdueCount === 0) {
    await prisma.$transaction([
      prisma.company.update({ where: { id: companyId }, data: { status: CompanyStatus.ACTIVE } }),
      prisma.project.updateMany({
        where: { companyId, status: ProjectStatus.SUSPENDED },
        data: { status: ProjectStatus.ACTIVE },
      }),
    ]);
  } else if (company.status === CompanyStatus.ACTIVE) {
    await prisma.company.update({ where: { id: companyId }, data: { status: CompanyStatus.OVERDUE } });
  }
}

export const paymentService = {
  /** Gera (ou reaproveita) o link oficial da InfinitePay para a fatura */
  async getCheckoutLink(invoiceId: string): Promise<string> {
    const invoice = await prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: {
        company: {
          select: {
            name: true,
            email: true,
            phone: true,
            contacts: { where: { isPrimary: true }, take: 1, select: { name: true, email: true, phone: true } },
          },
        },
      },
    });
    if (!invoice) throw new Error("Fatura não encontrada.");
    if (invoice.status === InvoiceStatus.PAID) throw new Error("Esta fatura já foi paga.");
    if (invoice.status === InvoiceStatus.CANCELLED) throw new Error("Esta fatura foi cancelada.");
    if (isOfficialLink(invoice)) return invoice.checkoutUrl!;

    const orderNsu = invoice.chargeId || `${invoice.code}-${Date.now().toString(36).toUpperCase()}`;
    const primary = invoice.company.contacts[0];
    const result = await infinitePay.createCheckoutLink({
      orderNsu,
      amountInCents: Math.round(Number(invoice.amount) * 100),
      description: `${invoice.code} - ${invoice.description}`,
      customer: {
        name: primary?.name || invoice.company.name,
        email: primary?.email || invoice.company.email,
        phone: primary?.phone || invoice.company.phone,
      },
    });

    await prisma.invoice.update({
      where: { id: invoiceId },
      data: { chargeId: orderNsu, checkoutUrl: result.checkoutUrl, gatewayResponse: result.rawResponse },
    });
    return result.checkoutUrl;
  },

  async getCheckoutLinkOrNull(invoiceId: string): Promise<string | null> {
    try {
      return await this.getCheckoutLink(invoiceId);
    } catch (error) {
      console.warn(`[payment] Sem link para a fatura ${invoiceId}:`, error);
      return null;
    }
  },

  /**
   * Baixa automática vinda do webhook. O conteúdo do webhook NÃO é prova:
   * localiza a fatura pelo order_nsu exato, confirma na InfinitePay e confere o valor.
   */
  async confirmGatewayPayment(params: { orderNsu: string; transactionNsu?: string; slug?: string }) {
    const invoice = await prisma.invoice.findUnique({ where: { chargeId: params.orderNsu } });
    if (!invoice) return { confirmed: false, reason: "Fatura não encontrada para este order_nsu." };
    if (invoice.status === InvoiceStatus.PAID) return { confirmed: true, reason: "Fatura já estava paga." };

    const check = await infinitePay.checkPayment(params);
    if (!check.paid) return { confirmed: false, reason: "InfinitePay não confirmou o pagamento." };

    const expected = Math.round(Number(invoice.amount) * 100);
    const confirmedAmount = check.paidAmountInCents ?? check.amountInCents;
    if (confirmedAmount === undefined || confirmedAmount < expected) {
      console.warn(`[payment] Valor confirmado (${confirmedAmount}) < fatura (${expected}) em ${params.orderNsu}.`);
      return { confirmed: false, reason: "Valor pago menor que o valor da fatura." };
    }

    await this.markAsPaid({
      invoiceId: invoice.id,
      method: resolveMethod(check.captureMethod),
      paidDate: new Date(),
      receiptUrl: check.receiptUrl,
    });
    return { confirmed: true, reason: "Pagamento confirmado na InfinitePay." };
  },

  /** Marca como paga de forma idempotente (trava contra baixa duplicada) */
  async markAsPaid(params: { invoiceId: string; method: PaymentMethod; paidDate: Date; receiptUrl?: string }) {
    const claimed = await prisma.invoice.updateMany({
      where: { id: params.invoiceId, status: { in: [InvoiceStatus.PENDING, InvoiceStatus.OVERDUE] } },
      data: {
        status: InvoiceStatus.PAID,
        paidDate: params.paidDate,
        method: params.method,
        ...(params.receiptUrl ? { receiptUrl: params.receiptUrl } : {}),
      },
    });
    if (claimed.count === 0) return { alreadyProcessed: true };

    const invoice = await prisma.invoice.findUniqueOrThrow({
      where: { id: params.invoiceId },
      include: { project: { select: { name: true } } },
    });
    await refreshCompanyFinancialStatus(invoice.companyId);

    sendPaymentConfirmation(invoice.id).catch((error) =>
      console.warn("[payment] Falha ao enviar confirmação no WhatsApp:", error),
    );
    return { alreadyProcessed: false };
  },

  async syncWithGateway(invoiceId: string) {
    const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId } });
    if (!invoice?.chargeId) return { confirmed: false, reason: "Fatura ainda sem link de pagamento." };
    return this.confirmGatewayPayment({ orderNsu: invoice.chargeId });
  },
};

/** Cria uma fatura com código pesquisável único */
export async function createInvoiceRecord(data: {
  companyId: string;
  projectId?: string | null;
  description: string;
  amount: number;
  dueDate: Date | string;
  notes?: string;
  /** Só para faturas de ciclo de projeto (geração recorrente) */
  cycleKey?: string | null;
}) {
  return createWithUniqueCode(() =>
    prisma.invoice.create({
      data: {
        code: generateCode("FAT"),
        companyId: data.companyId,
        projectId: data.projectId || null,
        description: data.description,
        amount: data.amount,
        dueDate: toUtcNoon(data.dueDate),
        notes: data.notes,
        cycleKey: data.cycleKey ?? null,
      },
    }),
  );
}
