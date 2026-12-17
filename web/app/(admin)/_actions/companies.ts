"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-guards";
import { runAction, BusinessError } from "@/lib/actions";
import { companySchema, contactSchema, createCompanySchema } from "@/lib/validation/schemas";
import { idSchema } from "@/lib/validation/common";
import { normalizePhoneForDatabase } from "@/lib/utils/masks";
import { describeAccess, provisionPortalAccess, type AccessResult } from "@/lib/services/access/service";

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
  return runAction(
    async () => {
      await requireAdmin();
      const { contactName, contactEmail, contactPhone, sendAccess, ...data } = createCompanySchema.parse(input);
      await ensureUniqueDocument(data.document);

      // Responsável: herda os dados da empresa quando não informados
      const email = contactEmail ?? data.email;
      const phone = contactPhone ?? data.phone;
      if (sendAccess && !email) {
        throw new BusinessError("Informe o e-mail do responsável (ou da empresa) para enviar o acesso ao portal.");
      }
      if (email) {
        await ensureEmailFree(email);
        const user = await prisma.user.findUnique({ where: { email }, select: { role: true } });
        if (user?.role === "ADMIN") throw new BusinessError("Este e-mail pertence a um administrador.");
      }

      const company = await prisma.company.create({
        data: { ...data, phone: data.phone ? normalizePhoneForDatabase(data.phone) : undefined },
      });

      let contactId: string | null = null;
      if (email) {
        const contact = await prisma.contact.create({
          data: {
            companyId: company.id,
            name: contactName ?? data.name,
            email,
            phone: phone ? normalizePhoneForDatabase(phone) : null,
            isPrimary: true,
            receivesWhatsapp: true,
          },
        });
        contactId = contact.id;
      }

      let access: AccessResult | null = null;
      if (contactId && sendAccess) {
        // O cliente já foi salvo: se o envio falhar, o admin pode reenviar pelo botão da chave
        access = await provisionPortalAccess(contactId).catch((error) => {
          console.error("[clientes] Falha ao liberar acesso:", error);
          return { email: false, whatsapp: false, temporaryPassword: null };
        });
      }

      revalidateCompany();
      return { id: company.id, access };
    },
    (result) => (result.access ? `Cliente cadastrado. ${describeAccess(result.access)}` : "Cliente cadastrado."),
  );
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

/** Libera (ou reenvia) acesso ao portal: cria/reseta o login e envia por e-mail + WhatsApp */
export async function grantPortalAccessAction(contactId: unknown) {
  return runAction(
    async () => {
      await requireAdmin();
      const id = idSchema.parse(contactId);
      const result = await provisionPortalAccess(id);
      const contact = await prisma.contact.findUnique({ where: { id }, select: { companyId: true } });
      revalidateCompany(contact?.companyId);
      return result;
    },
    (result) => describeAccess(result),
  );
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
