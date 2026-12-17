/** Repete a criação quando o código aleatório (hash) colide com um existente */
export async function createWithUniqueCode<T>(create: () => Promise<T>, attempts = 5): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return await create();
    } catch (error) {
      lastError = error;
      const prismaError = error as { code?: string; meta?: { target?: unknown } };
      const target = JSON.stringify(prismaError.meta?.target ?? "");
      if (prismaError.code !== "P2002" || !target.includes("code")) throw error;
    }
  }
  throw lastError;
}
