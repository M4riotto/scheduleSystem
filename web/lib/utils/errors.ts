/**
 * Extrai a mensagem de um erro capturado em `catch` (que é sempre `unknown`).
 * Retorna string vazia quando o valor não carrega mensagem, permitindo
 * `getErrorMessage(caughtError) || "Mensagem padrão"`.
 */
export function getErrorMessage(caughtError: unknown): string {
  if (caughtError instanceof Error) {
    return caughtError.message;
  }

  if (typeof caughtError === "string") {
    return caughtError;
  }

  if (
    typeof caughtError === "object" &&
    caughtError !== null &&
    "message" in caughtError &&
    typeof caughtError.message === "string"
  ) {
    return caughtError.message;
  }

  return "";
}
