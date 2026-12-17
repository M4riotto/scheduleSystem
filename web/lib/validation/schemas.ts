import { z } from "zod";
import {
  dateInputSchema,
  documentSchema,
  idSchema,
  moneySchema,
  optionalText,
  phoneSchema,
  urlSchema,
} from "./common";

// ---------- Clientes ----------
export const companySchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do cliente").max(160),
  tradeName: optionalText(160),
  document: documentSchema,
  email: z
    .string()
    .trim()
    .toLowerCase()
    .optional()
    .transform((value) => (value ? value : undefined))
    .refine((value) => !value || z.email().safeParse(value).success, "E-mail inválido"),
  phone: phoneSchema,
  address: optionalText(300),
  notes: optionalText(2000),
  status: z.enum(["ACTIVE", "OVERDUE", "SUSPENDED", "INACTIVE"]).default("ACTIVE"),
});
export type CompanyInput = z.input<typeof companySchema>;

/**
 * Cadastro de cliente novo: empresa + responsável (vira contato principal e login do portal).
 * Campos do responsável vazios herdam os da empresa (nome, e-mail, telefone).
 */
export const createCompanySchema = companySchema.extend({
  contactName: optionalText(120),
  contactEmail: z
    .string()
    .trim()
    .toLowerCase()
    .optional()
    .transform((value) => (value ? value : undefined))
    .refine((value) => !value || z.email().safeParse(value).success, "E-mail inválido"),
  contactPhone: phoneSchema,
  sendAccess: z.boolean().default(true),
});
export type CreateCompanyInput = z.input<typeof createCompanySchema>;

export const contactSchema = z.object({
  companyId: idSchema,
  name: z.string().trim().min(2, "Informe o nome").max(120),
  email: z.email("E-mail inválido").trim().toLowerCase().max(160),
  phone: phoneSchema,
  cpf: documentSchema,
  role: optionalText(80),
  isPrimary: z.boolean().default(false),
  receivesWhatsapp: z.boolean().default(true),
});
export type ContactInput = z.input<typeof contactSchema>;

// ---------- Projetos ----------
export const projectSchema = z
  .object({
    companyId: idSchema,
    name: z.string().trim().min(2, "Informe o nome do projeto").max(160),
    url: urlSchema,
    description: optionalText(2000),
    amount: moneySchema,
    billingCycle: z.enum(["MONTHLY", "QUARTERLY", "SEMIANNUAL", "YEARLY", "ONE_TIME"]),
    dueDay: z.coerce.number().int().min(1, "Dia entre 1 e 31").max(31, "Dia entre 1 e 31"),
    startDate: dateInputSchema,
    endDate: dateInputSchema.optional().or(z.literal("").transform(() => undefined)),
    firstDueDate: dateInputSchema,
    status: z.enum(["ACTIVE", "PAUSED", "SUSPENDED", "CANCELLED"]).default("ACTIVE"),
    slaHours: z
      .union([z.coerce.number().int().min(1).max(720), z.literal("").transform(() => undefined)])
      .optional(),
    monitorEnabled: z.boolean().default(true),
    monitorNotifyClient: z.boolean().default(false),
    /** Só no cadastro: gera a 1ª fatura na hora e envia ao cliente (sem esperar a antecedência) */
    generateNow: z.boolean().default(false),
  })
  .refine((data) => !data.endDate || data.endDate >= data.startDate, {
    message: "O fim do contrato deve ser depois do início",
    path: ["endDate"],
  });
export type ProjectInput = z.input<typeof projectSchema>;

// ---------- Faturas ----------
export const invoiceSchema = z.object({
  companyId: idSchema,
  projectId: idSchema.optional().or(z.literal("").transform(() => undefined)),
  description: z.string().trim().min(2, "Descreva a fatura").max(200),
  amount: moneySchema.refine((value) => value > 0, "O valor deve ser maior que zero"),
  dueDate: dateInputSchema,
  notes: optionalText(1000),
  /** Envia a cobrança (link InfinitePay) ao cliente assim que a fatura é criada */
  sendNow: z.boolean().default(true),
});
export type InvoiceInput = z.input<typeof invoiceSchema>;

export const markPaidSchema = z.object({
  invoiceId: idSchema,
  method: z.enum(["PIX", "CREDIT_CARD", "BOLETO", "CASH", "TRANSFER"]),
  paidDate: dateInputSchema,
});

// ---------- Chamados ----------
export const ticketTypeEnum = z.enum(["CHANGE", "BUG", "FEATURE", "QUESTION", "FINANCIAL", "OTHER"]);
export const ticketPriorityEnum = z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]);
export const ticketStatusEnum = z.enum(["OPEN", "IN_PROGRESS", "WAITING_CLIENT", "RESOLVED", "CLOSED"]);

export const newTicketSchema = z.object({
  projectId: idSchema.optional().or(z.literal("").transform(() => undefined)),
  type: ticketTypeEnum,
  priority: ticketPriorityEnum.default("NORMAL"),
  title: z.string().trim().min(4, "Dê um título ao chamado").max(140),
  description: z.string().trim().min(10, "Descreva com um pouco mais de detalhe").max(5000),
});
export type NewTicketInput = z.input<typeof newTicketSchema>;

export const adminNewTicketSchema = newTicketSchema.extend({ companyId: idSchema });

export const ticketReplySchema = z.object({
  ticketId: idSchema,
  body: z.string().trim().min(1, "Escreva uma mensagem").max(5000),
  isInternal: z.boolean().default(false),
  newStatus: ticketStatusEnum.optional(),
});

export const ticketUpdateSchema = z.object({
  ticketId: idSchema,
  status: ticketStatusEnum.optional(),
  priority: ticketPriorityEnum.optional(),
});

// ---------- Contratos ----------
export const documentUploadSchema = z.object({
  companyId: idSchema,
  projectId: idSchema.optional().or(z.literal("").transform(() => undefined)),
  type: z.enum(["CONTRACT", "PROPOSAL", "ADDENDUM", "OTHER"]),
  title: z.string().trim().min(2, "Informe o título").max(160),
  description: optionalText(1000),
  notify: z.boolean().default(true),
});

export const signDocumentSchema = z.object({
  documentId: idSchema,
  code: z.string().trim().regex(/^\d{6}$/, "Código de 6 dígitos").optional(),
  signerDocument: documentSchema,
  agreed: z.literal(true, { error: "Você precisa concordar com os termos" }),
  // PNG em base64 vindo do canvas (limite ~500KB)
  signaturePng: z
    .string()
    .startsWith("data:image/png;base64,", "Assinatura inválida")
    .max(700_000, "Assinatura muito grande"),
});

// ---------- Busca ----------
export const searchSchema = z.string().trim().min(2).max(80);
