/**
 * Utilitários de Máscaras e Formatação para Front-end e Banco de Dados
 * Focado na integridade para envio de mensagens via WhatsApp API
 */

/**
 * Remove todos os caracteres não numéricos
 */
export function cleanDigits(value?: string | null): string {
  if (!value) return "";
  return value.replace(/\D/g, "");
}

/**
 * Aplica máscara visual dinâmica de telefone brasileiro para inputs
 * Formatos suportados:
 * - (00) 0000-0000 (10 dígitos - fixo)
 * - (00) 00000-0000 (11 dígitos - celular)
 */
export function maskPhone(value?: string | null): string {
  if (!value) return "";

  let digits = cleanDigits(value);

  // Se o usuário digitou ou colou o DDI 55 no início com mais de 11 dígitos, remove o 55 para aplicar a máscara local
  if (digits.startsWith("55") && digits.length > 11) {
    digits = digits.slice(2);
  }

  // Limita a no máximo 11 dígitos (DDD + 9 dígitos de celular)
  digits = digits.slice(0, 11);

  if (digits.length <= 2) {
    return digits.length > 0 ? `(${digits}` : "";
  }

  if (digits.length <= 6) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  }

  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }

  // Celular com 9 dígitos: (XX) XXXXX-XXXX
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
}

/**
 * Normaliza o telefone para persistência no Banco de Dados
 * Garante rigorosamente o padrão internacional E.164 para APIs de WhatsApp:
 * [Código do País 55][DDD com 2 dígitos][Número com 8 ou 9 dígitos]
 * Exemplo de retorno: "5512988367044"
 */
export function normalizePhoneForDatabase(value?: string | null): string {
  if (!value) return "";

  const digits = cleanDigits(value);
  if (!digits) return "";

  // Se já começar com 55 e tiver 12 ou 13 dígitos
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) {
    return digits;
  }

  // Se tiver 10 ou 11 dígitos (DDD + número), adiciona o DDI do Brasil (55)
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }

  // Caso seja um número internacional digitado completo
  return digits;
}

/**
 * Formata um telefone vindo do banco (ex: "5512988367044") para exibição amigável na UI
 * Retorna: "(12) 98836-7044"
 */
export function formatPhoneDisplay(value?: string | null): string {
  if (!value) return "";

  let digits = cleanDigits(value);

  // Se vier com o DDI 55 nacional, extrai o número local para exibição limpa
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) {
    digits = digits.slice(2);
  }

  return maskPhone(digits);
}

/**
 * Valida se um número de telefone é válido para envio de WhatsApp
 * Requer DDD (2 dígitos) e número de celular (9 dígitos) ou fixo (8 dígitos)
 */
export function isValidPhone(value?: string | null): boolean {
  if (!value) return false;
  const digits = cleanDigits(value);

  // Sem DDI: 10 ou 11 dígitos
  if (digits.length === 10 || digits.length === 11) {
    const ddd = parseInt(digits.slice(0, 2), 10);
    return ddd >= 11 && ddd <= 99;
  }

  // Com DDI 55: 12 ou 13 dígitos
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) {
    const ddd = parseInt(digits.slice(2, 4), 10);
    return ddd >= 11 && ddd <= 99;
  }

  return false;
}

/**
 * Máscara de CPF: 000.000.000-00
 */
export function maskCpf(value?: string | null): string {
  if (!value) return "";
  const digits = cleanDigits(value).slice(0, 11);

  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

/**
 * Máscara de Moeda (BRL)
 */
export function maskCurrency(value?: number | string | null): string {
  if (value === null || value === undefined) return "R$ 0,00";
  const num = typeof value === "number" ? value : parseFloat(value.toString().replace(/\D/g, "")) / 100;
  if (isNaN(num)) return "R$ 0,00";

  return num.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}
