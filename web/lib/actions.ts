import "server-only";
import { z } from "zod";
import { AuthorizationError } from "@/lib/auth-guards";
import { getErrorMessage } from "@/lib/utils/errors";

export type ActionResult<T = undefined> =
  | { success: true; data: T; message?: string }
  | { success: false; error: string; fieldErrors?: Record<string, string[]> };

/** Erro de regra de negócio: a mensagem é segura para mostrar ao usuário */
export class BusinessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BusinessError";
  }
}

/**
 * Executa uma action com tratamento padrão de erros.
 * Erros inesperados NÃO vazam detalhes internos para o navegador (só vão para o log).
 */
export async function runAction<T>(
  handler: () => Promise<T>,
  message?: string | ((data: T) => string | undefined),
): Promise<ActionResult<T>> {
  try {
    const data = await handler();
    return { success: true, data, message: typeof message === "function" ? message(data) : message };
  } catch (caughtError) {
    if (caughtError instanceof z.ZodError) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of caughtError.issues) {
        const key = issue.path.join(".") || "_";
        (fieldErrors[key] ||= []).push(issue.message);
      }
      return {
        success: false,
        error: caughtError.issues[0]?.message || "Dados inválidos.",
        fieldErrors,
      };
    }
    if (caughtError instanceof AuthorizationError || caughtError instanceof BusinessError) {
      return { success: false, error: caughtError.message };
    }
    console.error("[action] Erro inesperado:", caughtError);
    return {
      success: false,
      error: process.env.NODE_ENV === "production"
        ? "Não foi possível concluir a operação. Tente novamente."
        : getErrorMessage(caughtError) || "Erro inesperado.",
    };
  }
}
