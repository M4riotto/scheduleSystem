/**
 * Cria (ou promove) o usuário ADMIN.
 *   ADMIN_EMAIL=voce@dominio.com ADMIN_PASSWORD='SenhaForte123' ADMIN_NAME='Seu Nome' npm run db:seed
 *
 * Usa o mesmo algoritmo de hash do Better Auth (scrypt), sem carregar o servidor Next.
 */
import "dotenv/config";
import crypto from "crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? "";
  const name = process.env.ADMIN_NAME?.trim() || "Administrador";

  if (!email || password.length < 10) {
    throw new Error("Defina ADMIN_EMAIL e ADMIN_PASSWORD (mínimo 10 caracteres) para criar o admin.");
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    await prisma.user.update({ where: { id: existing.id }, data: { role: "ADMIN", emailVerified: true } });
    console.log(`Usuário já existia (${email}). Papel ADMIN aplicado, senha mantida.`);
    return;
  }

  const userId = crypto.randomUUID();
  await prisma.user.create({
    data: {
      id: userId,
      email,
      name,
      role: "ADMIN",
      emailVerified: true,
      accounts: {
        create: {
          id: crypto.randomUUID(),
          accountId: userId,
          providerId: "credential",
          password: await hashPassword(password),
        },
      },
    },
  });
  console.log(`Admin criado: ${email}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
