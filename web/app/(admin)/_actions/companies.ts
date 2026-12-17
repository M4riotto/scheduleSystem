"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/auth-guards";
import { runAction, BusinessError } from "@/lib/actions";
import { companySchema, contactSchema } from "@/lib/validation/schemas";
import { idSchema } from "@/lib/validation/common";
import { normalizePhoneForDatabase } from "@/lib/utils/masks";
import { emailService } from "@/lib/services/email/service";
import { sendAccessCredentials } from "@/lib/whatsapp/messages";

function revalidateCompany(companyId?: string) {
  revalidatePath("/clientes");
  if (companyId) revalidatePath(`/clientes/${companyId}`);
}

async function ensureUniqueDocument(document: string | undefined, ignoreId?: string) {
  if (!document) return;
  const existing = await prisma.company.findUnique({ where: { document }, select: { id: true, name: true } });
  if (existing && existing.id !== ignoreId) {
    throw new BusinessError(`Já existe um cliente com este CPF/CNPJ: ${existing.name}.`);
  }
}

export async function createCompanyAction(input: unknown) {
  return runAction(async () => {
    await requireAdmin();
    const data = companySchema.parse(input);
    await ensureUniqueDocument(data.document);
    const company = await prisma.company.create({
      data: { ...data, phone: data.phone ? normalizePhoneForDatabase(data.phone) : undefined },
    });
    revalidateCompany();
    return { id: company.id };
  }, "Cliente cadastrado.");
}

export async function updateCompanyAction(companyId: unknown, input: unknown) {
  return runAction(async () => {
    await requireAdmin();
    const id = idSchema.parse(companyId);
    const data = companySchema.parse(input);
    await ensureUniqueDocument(data.document, id);
    await prisma.company.update({
      where: { id },
      data: {
        ...data,
        tradeName: data.tradeName ?? null,
        document: data.document ?? null,
        email: data.email ?? null,
        phone: data.phone ? normalizePhoneForDatabase(data.phone) : null,
        address: data.address ?? null,
        notes: data.notes ?? null,
      },
    });
    revalidateCompany(id);
    return null;
  }, "Cliente atualizado.");
}

export async function deleteCompanyAction(companyId: unknown) {
  return runAction(async () => {
    await requireAdmin();
    const id = idSchema.parse(companyId);
    const [paid, signed] = await Promise.all([
      prisma.invoice.count({ where: { companyId: id, status: "PAID" } }),
      prisma.document.count({ where: { companyId: id, status: "SIGNED" } }),
    ]);
    if (paid > 0 || signed > 0) {
      throw new BusinessError("Este cliente tem histórico financeiro ou contratos assinados. Marque como Inativo em vez de excluir.");
    }
    const contacts = await prisma.contact.findMany({ where: { companyId: id, userId: { not: null } }, select: { userId: true } });
    await prisma.$transaction([
      prisma.user.deleteMany({ where: { id: { in: contacts.map((contact) => contact.userId!) } } }),
      prisma.company.delete({ where: { id } }),
    ]);
    revalidateCompany();
    return null;
  }, "Cliente excluído.");
}

// ---------- Contatos ----------

async function ensureEmailFree(email: string, ignoreContactId?: string) {
  const existing = await prisma.contact.findUnique({ where: { email }, select: { id: true } });
  if (existing && existing.id !== ignoreContactId) throw new BusinessError("Já existe um contato com este e-mail.");
}

export async function saveContactAction(contactId: unknown, input: unknown) {
  return runAction(async () => {
    await requireAdmin();
    const data = contactSchema.parse(input);
    const id = contactId ? idSchema.parse(contactId) : undefined;
    await ensureEmailFree(data.email, id);

    const payload = {
      name: data.name,
      email: data.email,
      phone: data.phone ? normalizePhoneForDatabase(data.phone) : null,
      cpf: data.cpf ?? null,
      role: data.role ?? null,
      isPrimary: data.isPrimary,
      receivesWhatsapp: data.receivesWhatsapp,
    };

    if (id) {
      const contact = await prisma.contact.findUnique({ where: { id } });
      if (!contact || contact.companyId !== data.companyId) throw new BusinessError("Contato não encontrado.");
      await prisma.contact.update({ where: { id }, data: payload });
      // Mantém o login sincronizado com o e-mail/nome do contato
      if (contact.userId) {
        await prisma.user.update({ where: { id: contact.userId }, data: { email: data.email, name: data.name } });
      }
    } else {
      await prisma.contact.create({ data: { ...payload, companyId: data.companyId } });
    }
    revalidateCompany(data.companyId);
    return null;
  }, "Contato salvo.");
}

export async function deleteContactAction(contactId: unknown) {
  return runAction(async () => {
    await requireAdmin();
    const id = idSchema.parse(contactId);
    const contact = await prisma.contact.findUnique({ where: { id }, include: { signatures: { select: { id: true } } } });
    if (!contact) throw new BusinessError("Contato não encontrado.");
    if (contact.signatures.length > 0) {
      throw new BusinessError("Este contato assinou documentos e não pode ser excluído. Revogue o acesso em vez disso.");
    }
    await prisma.$transaction([
      ...(contact.userId ? [prisma.user.delete({ where: { id: contact.userId } })] : []),
      prisma.contact.delete({ where: { id } }),
    ]);
    revalidateCompany(contact.companyId);
    return null;
  }, "Contato excluído.");
}

/** Gera senha temporária forte: 12 caracteres com letras e números */
function temporaryPassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = crypto.randomBytes(12);
  let password = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
  if (!/\d/.test(password)) password = password.slice(0, 11) + "7";
  return password;
}

/** Libera (ou reenvia) acesso ao portal: cria/reseta o usuário e envia por WhatsApp + e-mail */
export async function grantPortalAccessAction(contactId: unknown) {
  return runAction(async () => {
    await requireAdmin();
    const id = idSchema.parse(contactId);
    const contact = await prisma.contact.findUnique({ where: { id } });
    if (!contact) throw new BusinessError("Contato não encontrado.");

    const password = temporaryPassword();
    const ctx = await auth.$context;
    const passwordHash = await ctx.password.hash(password);

    let userId = contact.userId;
    const existingUser = await prisma.user.findUnique({ where: { email: contact.email } });
    if (existingUser && existingUser.id !== userId) {
      if (existingUser.role === "ADMIN") throw new BusinessError("Este e-mail pertence a um administrador.");
      const linked = await prisma.contact.findUnique({ where: { userId: existingUser.id } });
      if (linked && linked.id !== contact.id) throw new BusinessError("Este e-mail já está vinculado a outro contato.");
      userId = existingUser.id;
    }

    if (!userId) {
      const created = await auth.api.signUpEmail({ body: { email: contact.email, password, name: contact.name } });
      userId = created.user.id;
    } else {
      // Já existe: troca a senha e derruba sessões antigas
      await prisma.account.updateMany({ where: { userId, providerId: "credential" }, data: { password: passwordHash } });
      await prisma.session.deleteMany({ where: { userId } });
    }

    await prisma.$transaction([
      prisma.user.update({ where: { id: userId }, data: { role: "CLIENT", name: contact.name } }),
      prisma.contact.update({ where: { id: contact.id }, data: { userId } }),
    ]);

    const [whatsapp, email] = await Promise.all([
      contact.phone ? sendAccessCredentials(contact.phone, contact.name, contact.email, password) : Promise.resolve({ success: false }),
      emailService.sendAccessEmail({ name: contact.name, email: contact.email, temporaryPassword: password }),
    ]);
    revalidateCompany(contact.companyId);

    if (!whatsapp.success && !email.success) {
      // Nenhum canal funcionou: devolve a senha para o admin repassar manualmente
      return { delivered: false, temporaryPassword: password };
    }
    return { delivered: true, temporaryPassword: null };
  }, "Acesso liberado.");
}

export async function revokePortalAccessAction(contactId: unknown) {
  return runAction(async () => {
    await requireAdmin();
    const id = idSchema.parse(contactId);
    const contact = await prisma.contact.findUnique({ where: { id } });
    if (!contact?.userId) throw new BusinessError("Este contato não tem acesso.");
    await prisma.$transaction([
      prisma.contact.update({ where: { id }, data: { userId: null } }),
      prisma.user.delete({ where: { id: contact.userId } }),
    ]);
    revalidateCompany(contact.companyId);
    return null;
  }, "Acesso revogado.");
}
