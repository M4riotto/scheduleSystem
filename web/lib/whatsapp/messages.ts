import "server-only";
import { prisma } from "@/lib/prisma";
import { notifyAdmin, whatsappClient } from "./client";
import {
  adminLink,
  buildMessage,
  field,
  firstName,
  footer,
  header,
  portalLink,
  sanitizeUserText,
} from "./format";
import { formatBRL } from "@/lib/utils/format";
import { emailService } from "@/lib/services/email/service";
import { paymentShortLink } from "@/lib/services/payment/short-link";
import { formatDateDisplay } from "@/lib/utils/date";
import { TICKET_PRIORITY_LABEL, TICKET_STATUS_LABEL, TICKET_TYPE_LABEL } from "@/lib/labels";
import type { TicketStatus } from "@prisma/client";

type Recipient = { name: string; phone: string | null };

/**
 * Quem recebe WhatsApp da empresa. billingOnly = só responsáveis financeiros (com fallback para todos).
 * Sem nenhum contato com WhatsApp, usa o telefone cadastrado na própria empresa.
 */
async function companyRecipients(companyId: string, billingOnly = false): Promise<Recipient[]> {
  const contacts = await prisma.contact.findMany({
    where: { companyId, receivesWhatsapp: true, phone: { not: null } },
    select: { name: true, phone: true, isPrimary: true },
  });
  const primary = contacts.filter((contact) => contact.isPrimary);
  if (contacts.length > 0) return billingOnly && primary.length > 0 ? primary : contacts;

  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { name: true, phone: true } });
  return company?.phone ? [{ name: company.name, phone: company.phone }] : [];
}

/** E-mails para cobrança: responsáveis financeiros → demais contatos → e-mail da empresa */
async function billingEmails(companyId: string): Promise<{ name: string; email: string }[]> {
  const contacts = await prisma.contact.findMany({ where: { companyId }, select: { name: true, email: true, isPrimary: true } });
  const primary = contacts.filter((contact) => contact.isPrimary);
  if (contacts.length > 0) return primary.length > 0 ? primary : contacts;
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { name: true, email: true } });
  return company?.email ? [{ name: company.name, email: company.email }] : [];
}

async function sendToMany(recipients: Recipient[], build: (recipient: Recipient) => string) {
  let delivered = 0;
  for (const recipient of recipients) {
    const result = await whatsappClient.send(recipient.phone, build(recipient));
    if (result.success) delivered++;
  }
  return delivered;
}

// ==========================================
// FATURAS
// ==========================================

type InvoiceStage = "new" | "before" | "today" | "after";

const STAGE_COPY: Record<InvoiceStage, { emoji: string; title: string; text: (due: string) => string }> = {
  new: { emoji: "🧾", title: "Nova fatura disponível", text: (due) => `Sua fatura já está disponível, com vencimento em *${due}*.` },
  before: { emoji: "🗓️", title: "Lembrete de fatura", text: (due) => `Sua fatura vence em *${due}*.` },
  today: { emoji: "💳", title: "Fatura vence hoje", text: () => "Sua fatura vence *hoje*." },
  after: { emoji: "⚠️", title: "Fatura em atraso", text: (due) => `Sua fatura venceu em *${due}* e ainda consta em aberto.` },
};

const plain = (text: string) => text.replace(/\*/g, "");

/**
 * Envia a cobrança ao CLIENTE (WhatsApp + e-mail) com o link da InfinitePay.
 * O link carrega o order_nsu da fatura: o webhook confirma o pagamento e dá baixa sozinho.
 */
export async function sendInvoiceReminder(
  invoiceId: string,
  daysFromDue: number,
  checkoutUrl: string | null,
  options: { isNew?: boolean } = {},
): Promise<{ whatsapp: number; email: number }> {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: { project: { select: { name: true } } },
  });
  if (!invoice) return { whatsapp: 0, email: 0 };

  const stage: InvoiceStage = daysFromDue > 0 ? "after" : options.isNew ? "new" : daysFromDue === 0 ? "today" : "before";
  const copy = STAGE_COPY[stage];
  const due = formatDateDisplay(invoice.dueDate);
  // Link curto no próprio domínio (redireciona para o checkout da InfinitePay)
  const payUrl = checkoutUrl ? paymentShortLink(invoice.code) : portalLink("/faturas");

  const whatsapp = await sendToMany(await companyRecipients(invoice.companyId, true), (recipient) =>
    buildMessage(
      header(copy.emoji, copy.title),
      [`Olá, *${firstName(recipient.name)}*!`, copy.text(due)],
      [
        field("🔖", "Fatura", invoice.code),
        field("📁", "Projeto", invoice.project?.name),
        field("📝", "Descrição", invoice.description),
        field("💰", "Valor", formatBRL(invoice.amount)),
        field("📅", "Vencimento", due),
      ],
      checkoutUrl
        ? ["💳 *Pague por este link* _(Pix ou cartão)_:", payUrl, "_A baixa é automática assim que o pagamento é aprovado._"]
        : ["💳 *Pague pela Área do Cliente:*", payUrl],
      stage === "after" && "_Já pagou? Pode desconsiderar esta mensagem._",
      footer(),
    ),
  );

  let email = 0;
  for (const recipient of await billingEmails(invoice.companyId)) {
    const result = await emailService.sendInvoiceEmail({
      to: recipient.email,
      name: firstName(recipient.name),
      title: copy.title,
      intro: plain(copy.text(due)),
      code: invoice.code,
      description: invoice.description,
      amount: formatBRL(invoice.amount),
      dueDate: due,
      payUrl,
    });
    if (result.success) email++;
  }
  return { whatsapp, email };
}

export async function sendPaymentConfirmation(invoiceId: string) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: { project: { select: { name: true } }, company: { select: { name: true } } },
  });
  if (!invoice) return;
  const recipients = await companyRecipients(invoice.companyId, true);
  await sendToMany(recipients, (recipient) =>
    buildMessage(
      header("✅", "Pagamento confirmado"),
      [`Obrigado, *${firstName(recipient.name)}*! Recebemos seu pagamento.`],
      [
        field("🔖", "Fatura", invoice.code),
        field("📁", "Projeto", invoice.project?.name),
        field("💰", "Valor", formatBRL(invoice.amount)),
        invoice.receiptUrl ? field("🧾", "Comprovante", invoice.receiptUrl) : null,
      ],
      footer(),
    ),
  );
  await notifyAdmin(
    buildMessage(header("💰", "Pagamento recebido"), [
      field("🏢", "Cliente", invoice.company.name),
      field("🔖", "Fatura", invoice.code),
      field("💰", "Valor", formatBRL(invoice.amount)),
    ]),
  );
}

export async function sendProjectSuspended(companyId: string, projectNames: string[], totalOverdue: number) {
  const recipients = await companyRecipients(companyId, true);
  return sendToMany(recipients, (recipient) =>
    buildMessage(
      header("⛔", "Serviço suspenso"),
      [
        `Olá, *${firstName(recipient.name)}*.`,
        "Por causa de faturas em atraso, o(s) serviço(s) abaixo foi(ram) *suspenso(s)*:",
      ],
      projectNames.map((name) => `• ${name}`),
      [field("💰", "Total em aberto", formatBRL(totalOverdue))],
      ["Regularize pela Área do Cliente e a reativação é automática:", portalLink("/faturas")],
      footer(),
    ),
  );
}

// ==========================================
// CHAMADOS
// ==========================================

async function loadTicket(ticketId: string) {
  return prisma.ticket.findUnique({
    where: { id: ticketId },
    include: {
      company: { select: { name: true } },
      project: { select: { name: true } },
      openedBy: { select: { name: true, phone: true, receivesWhatsapp: true } },
    },
  });
}

async function ticketClientRecipients(ticket: NonNullable<Awaited<ReturnType<typeof loadTicket>>>) {
  if (ticket.openedBy?.phone && ticket.openedBy.receivesWhatsapp) {
    return [{ name: ticket.openedBy.name, phone: ticket.openedBy.phone }];
  }
  return companyRecipients(ticket.companyId, true);
}

export async function notifyTicketOpened(ticketId: string, openedByAdmin: boolean) {
  const ticket = await loadTicket(ticketId);
  if (!ticket) return;

  const details = [
    field("🔖", "Protocolo", ticket.code),
    field("🏢", "Cliente", ticket.company.name),
    field("📁", "Projeto", ticket.project?.name),
    field("🏷️", "Tipo", TICKET_TYPE_LABEL[ticket.type]),
    field("⚡", "Prioridade", TICKET_PRIORITY_LABEL[ticket.priority]),
  ];

  if (!openedByAdmin) {
    await notifyAdmin(
      buildMessage(
        header("🎫", "Novo chamado"),
        details,
        [`*${sanitizeUserText(ticket.title, 140)}*`, sanitizeUserText(ticket.description, 600)],
        [field("⏱️", "Responder até", ticket.slaDueAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }))],
        ["🔗 Abrir no painel:", adminLink(`/chamados/${ticket.id}`)],
      ),
    );
  }

  const recipients = await ticketClientRecipients(ticket);
  await sendToMany(recipients, (recipient) =>
    buildMessage(
      header("🎫", openedByAdmin ? "Chamado aberto para você" : "Recebemos seu chamado"),
      [`Olá, *${firstName(recipient.name)}*!`, openedByAdmin
        ? "Abrimos um chamado sobre o seu projeto:"
        : "Seu chamado foi registrado e já está na nossa fila."],
      [field("🔖", "Protocolo", ticket.code), field("📝", "Assunto", sanitizeUserText(ticket.title, 140))],
      ["Acompanhe e responda pela Área do Cliente:", portalLink(`/chamados/${ticket.id}`)],
      footer(),
    ),
  );
}

export async function notifyTicketReply(ticketId: string, from: "ADMIN" | "CLIENT", body: string) {
  const ticket = await loadTicket(ticketId);
  if (!ticket) return;
  const preview = sanitizeUserText(body, 500);

  if (from === "CLIENT") {
    await notifyAdmin(
      buildMessage(
        header("💬", "Nova resposta do cliente"),
        [field("🔖", "Protocolo", ticket.code), field("🏢", "Cliente", ticket.company.name)],
        preview,
        ["🔗", adminLink(`/chamados/${ticket.id}`)],
      ),
    );
    return;
  }

  const recipients = await ticketClientRecipients(ticket);
  await sendToMany(recipients, (recipient) =>
    buildMessage(
      header("💬", "Seu chamado foi respondido"),
      [`Olá, *${firstName(recipient.name)}*!`],
      [field("🔖", "Protocolo", ticket.code), field("📝", "Assunto", sanitizeUserText(ticket.title, 140))],
      preview,
      ["Responda pela Área do Cliente:", portalLink(`/chamados/${ticket.id}`)],
      footer(),
    ),
  );
}

const STATUS_NOTIFY: Partial<Record<TicketStatus, { emoji: string; text: string }>> = {
  IN_PROGRESS: { emoji: "🛠️", text: "Seu chamado está *em andamento*." },
  WAITING_CLIENT: { emoji: "⏳", text: "Precisamos de um retorno seu para continuar." },
  RESOLVED: { emoji: "✅", text: "Seu chamado foi *resolvido*. Se algo não ficou certo, é só responder." },
  CLOSED: { emoji: "📦", text: "Seu chamado foi *finalizado*. Obrigado!" },
};

export async function notifyTicketStatus(ticketId: string, status: TicketStatus) {
  const copy = STATUS_NOTIFY[status];
  if (!copy) return;
  const ticket = await loadTicket(ticketId);
  if (!ticket) return;
  const recipients = await ticketClientRecipients(ticket);
  await sendToMany(recipients, (recipient) =>
    buildMessage(
      header(copy.emoji, `Chamado ${TICKET_STATUS_LABEL[status]}`),
      [`Olá, *${firstName(recipient.name)}*!`, copy.text],
      [field("🔖", "Protocolo", ticket.code), field("📝", "Assunto", sanitizeUserText(ticket.title, 140))],
      [portalLink(`/chamados/${ticket.id}`)],
      footer(),
    ),
  );
}

export async function notifySlaBreaches(tickets: { code: string; title: string; companyName: string; id: string; late: boolean }[]) {
  if (tickets.length === 0) return;
  await notifyAdmin(
    buildMessage(
      header("⏰", "Prazo de atendimento"),
      tickets.map(
        (ticket) =>
          `${ticket.late ? "🔴 *Atrasado*" : "🟡 *Vence em breve*"} · ${ticket.code} · ${ticket.companyName}\n   ${sanitizeUserText(ticket.title, 80)}\n   ${adminLink(`/chamados/${ticket.id}`)}`,
      ),
    ),
  );
}

// ==========================================
// CONTRATOS
// ==========================================

export async function notifyDocumentToSign(documentId: string) {
  const document = await prisma.document.findUnique({ where: { id: documentId } });
  if (!document) return;
  const recipients = await companyRecipients(document.companyId, true);
  return sendToMany(recipients, (recipient) =>
    buildMessage(
      header("✍️", "Contrato para assinar"),
      [`Olá, *${firstName(recipient.name)}*!`, "Um documento foi enviado para sua assinatura eletrônica."],
      [field("🔖", "Código", document.code), field("📄", "Documento", document.title)],
      ["Leia e assine pela Área do Cliente:", portalLink("/contratos")],
      footer(),
    ),
  );
}

export function sendSignatureCode(phone: string, name: string, code: string, documentCode: string) {
  return whatsappClient.send(
    phone,
    buildMessage(
      header("🔐", "Código de assinatura"),
      [`Olá, *${firstName(name)}*!`, `Seu código para assinar o documento *${documentCode}* é:`],
      "```" + code + "```",
      "_Válido por 10 minutos. Não compartilhe este código com ninguém._",
      footer(),
    ),
  );
}

export async function notifyDocumentSigned(documentId: string) {
  const document = await prisma.document.findUnique({
    where: { id: documentId },
    include: { company: { select: { name: true } }, signature: true },
  });
  if (!document?.signature) return;
  await notifyAdmin(
    buildMessage(header("✅", "Contrato assinado"), [
      field("🏢", "Cliente", document.company.name),
      field("🔖", "Código", document.code),
      field("📄", "Documento", document.title),
      field("✍️", "Assinado por", document.signature.signerName),
    ]),
  );
}

// ==========================================
// MONITORAMENTO
// ==========================================

export async function notifyMonitorChange(projectId: string, isUp: boolean, detail: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: { company: { select: { name: true } } },
  });
  if (!project) return;
  const title = isUp ? "Site voltou ao ar" : "Site fora do ar";
  const emoji = isUp ? "🟢" : "🔴";

  await notifyAdmin(
    buildMessage(header(emoji, title), [
      field("🏢", "Cliente", project.company.name),
      field("📁", "Projeto", project.name),
      field("🔗", "Link", project.url),
      field("ℹ️", "Detalhe", detail),
    ]),
  );

  if (project.monitorNotifyClient) {
    const recipients = await companyRecipients(project.companyId);
    await sendToMany(recipients, (recipient) =>
      buildMessage(
        header(emoji, title),
        [
          `Olá, *${firstName(recipient.name)}*!`,
          isUp
            ? `O projeto *${project.name}* voltou a funcionar normalmente.`
            : `Detectamos que o projeto *${project.name}* está fora do ar. Já estamos verificando.`,
        ],
        footer(),
      ),
    );
  }
}

// ==========================================
// ACESSO
// ==========================================

export function sendAccessCredentials(phone: string, name: string, email: string, temporaryPassword: string) {
  return whatsappClient.send(
    phone,
    buildMessage(
      header("🔑", "Acesso à Área do Cliente"),
      [`Olá, *${firstName(name)}*! Seu acesso foi liberado.`],
      [field("📧", "E-mail", email), `🔒 *Senha temporária:*`, "```" + temporaryPassword + "```"],
      ["Acesse:", portalLink()],
      "_Recomendamos trocar a senha no primeiro acesso._",
      footer(),
    ),
  );
}
