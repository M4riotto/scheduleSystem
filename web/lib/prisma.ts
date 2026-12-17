import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

declare global {
  var prisma: PrismaClient | undefined;
}

/**
 * A conexão só abre na primeira consulta, então o build funciona sem DATABASE_URL.
 * Em execução, sem DATABASE_URL a primeira consulta falha com erro de conexão.
 */
function createPrismaClient() {
  const connectionString = process.env.DATABASE_URL || "postgresql://missing-database-url@localhost:5432/missing";
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

export const prisma = globalThis.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalThis.prisma = prisma;
}
