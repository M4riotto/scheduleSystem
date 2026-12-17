import "server-only";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { BusinessError } from "@/lib/actions";
import { emailService } from "@/lib/services/email/service";
import { sendAccessCredentials } from "@/lib/whatsapp/messages";

/** Senha temporária forte: 12 caracteres, letras e números (sem caracteres ambíguos) */
function temporaryPassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = crypto.randomBytes(12);
  let password = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
  if (!/\d/.test(password)) password = password.slice(0, 11) + "7";
  if (!/[a-zA-Z]/.test(password)) password = "K" + password.slice(1);
  return password;
}

export interface AccessResult {
  /** Canais em que os dados chegaram */
  email: boolean;
  whatsapp: boolean;
  /** Só preenchida quando NENHUM canal funcionou — para o admin repassar manualmente */
  temporaryPassword: string | null;
}

/**
 * Cria (ou reseta) o login do contato e envia e-mail + WhatsApp com
 * e-mail de acesso, senha temporária e o link da Área do Cliente.
 */
export async function provisionPortalAccess(contactId: string): Promise<AccessResult> {
  const contact = await prisma.contact.findUnique({ where: { id: contactId } });
  if (!contact) throw new BusinessError("Contato não encontrado.");

  const password = temporaryPassword();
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
    // Já existe: troca a senha e derruba as sessões antigas
    const ctx = await auth.$context;
    await prisma.account.updateMany({
      where: { userId, providerId: "credential" },
      data: { password: await ctx.password.hash(password) },
    });
    await prisma.session.deleteMany({ where: { userId } });
  }

  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { role: "CLIENT", name: contact.name, emailVerified: true } }),
    prisma.contact.update({ where: { id: contact.id }, data: { userId } }),
  ]);

  const company = await prisma.company.findUnique({ where: { id: contact.companyId }, select: { name: true } });
  const [whatsapp, email] = await Promise.all([
    contact.phone
      ? sendAccessCredentials(contact.phone, contact.name, contact.email, password)
      : Promise.resolve({ success: false }),
    emailService.sendAccessEmail({
      name: contact.name,
      email: contact.email,
      companyName: company?.name ?? "",
      temporaryPassword: password,
    }),
  ]);

  return {
    email: email.success,
    whatsapp: whatsapp.success,
    temporaryPassword: !email.success && !whatsapp.success ? password : null,
  };
}

/** Texto amigável para o toast do admin */
export function describeAccess(result: AccessResult): string {
  const channels = [result.email && "e-mail", result.whatsapp && "WhatsApp"].filter(Boolean).join(" e ");
  return channels ? `Dados de acesso enviados por ${channels}.` : "Não foi possível enviar os dados de acesso.";
}
