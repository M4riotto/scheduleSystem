import type {
  BillingCycle,
  CompanyStatus,
  DocumentStatus,
  DocumentType,
  InvoiceStatus,
  PaymentMethod,
  ProjectStatus,
  TicketPriority,
  TicketStatus,
  TicketType,
} from "@prisma/client";

export const COMPANY_STATUS_LABEL: Record<CompanyStatus, string> = {
  ACTIVE: "Ativo",
  OVERDUE: "Em atraso",
  SUSPENDED: "Suspenso",
  INACTIVE: "Inativo",
};

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  ACTIVE: "Ativo",
  PAUSED: "Pausado",
  SUSPENDED: "Suspenso",
  CANCELLED: "Cancelado",
};

export const BILLING_CYCLE_LABEL: Record<BillingCycle, string> = {
  MONTHLY: "Mensal",
  QUARTERLY: "Trimestral",
  SEMIANNUAL: "Semestral",
  YEARLY: "Anual",
  ONE_TIME: "Avulso (uma vez)",
};

export const BILLING_CYCLE_MONTHS: Record<BillingCycle, number> = {
  MONTHLY: 1,
  QUARTERLY: 3,
  SEMIANNUAL: 6,
  YEARLY: 12,
  ONE_TIME: 0,
};

export const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  PENDING: "Pendente",
  PAID: "Paga",
  OVERDUE: "Vencida",
  CANCELLED: "Cancelada",
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  PIX: "Pix",
  CREDIT_CARD: "Cartão",
  BOLETO: "Boleto",
  CASH: "Dinheiro",
  TRANSFER: "Transferência",
};

export const DOCUMENT_TYPE_LABEL: Record<DocumentType, string> = {
  CONTRACT: "Contrato",
  PROPOSAL: "Proposta",
  ADDENDUM: "Aditivo",
  OTHER: "Outro",
};

export const DOCUMENT_STATUS_LABEL: Record<DocumentStatus, string> = {
  PENDING_SIGNATURE: "Aguardando assinatura",
  SIGNED: "Assinado",
  ACTIVE: "Disponível",
  CANCELLED: "Cancelado",
};

export const TICKET_TYPE_LABEL: Record<TicketType, string> = {
  CHANGE: "Alteração",
  BUG: "Erro / Bug",
  FEATURE: "Nova funcionalidade",
  QUESTION: "Dúvida",
  FINANCIAL: "Financeiro",
  OTHER: "Outro",
};

export const TICKET_PRIORITY_LABEL: Record<TicketPriority, string> = {
  LOW: "Baixa",
  NORMAL: "Normal",
  HIGH: "Alta",
  URGENT: "Urgente",
};

export const TICKET_STATUS_LABEL: Record<TicketStatus, string> = {
  OPEN: "Aberto",
  IN_PROGRESS: "Em andamento",
  WAITING_CLIENT: "Aguardando cliente",
  RESOLVED: "Resolvido",
  CLOSED: "Finalizado",
};

export type BadgeTone = "default" | "secondary" | "destructive" | "success" | "warning" | "outline";

export const INVOICE_STATUS_TONE: Record<InvoiceStatus, BadgeTone> = {
  PENDING: "warning",
  PAID: "success",
  OVERDUE: "destructive",
  CANCELLED: "outline",
};

export const TICKET_STATUS_TONE: Record<TicketStatus, BadgeTone> = {
  OPEN: "warning",
  IN_PROGRESS: "default",
  WAITING_CLIENT: "secondary",
  RESOLVED: "success",
  CLOSED: "outline",
};

export const TICKET_PRIORITY_TONE: Record<TicketPriority, BadgeTone> = {
  LOW: "outline",
  NORMAL: "secondary",
  HIGH: "warning",
  URGENT: "destructive",
};

export const COMPANY_STATUS_TONE: Record<CompanyStatus, BadgeTone> = {
  ACTIVE: "success",
  OVERDUE: "warning",
  SUSPENDED: "destructive",
  INACTIVE: "outline",
};

export const PROJECT_STATUS_TONE: Record<ProjectStatus, BadgeTone> = {
  ACTIVE: "success",
  PAUSED: "secondary",
  SUSPENDED: "destructive",
  CANCELLED: "outline",
};

export const DOCUMENT_STATUS_TONE: Record<DocumentStatus, BadgeTone> = {
  PENDING_SIGNATURE: "warning",
  SIGNED: "success",
  ACTIVE: "secondary",
  CANCELLED: "outline",
};
