/**
 * Datas de calendário (vencimentos) são gravadas ao MEIO-DIA UTC (12:00Z).
 * Assim o dia nunca "volta" um dia ao exibir no fuso de Brasília (UTC-3).
 */
const TIMEZONE = "America/Sao_Paulo";

/** "YYYY-MM-DD" do dia atual (ou da data informada) no fuso de Brasília */
export function calendarDayInSaoPaulo(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** Converte Date ou "YYYY-MM-DD" para Date ao meio-dia UTC do mesmo dia de calendário */
export function toUtcNoon(input: Date | string): Date {
  if (typeof input === "string") {
    const clean = input.split("T")[0].trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return new Date(`${clean}T12:00:00.000Z`);
  }
  const date = new Date(input);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 12));
}

/** Hoje (Brasília) ao meio-dia UTC */
export function todayUtcNoon(): Date {
  return toUtcNoon(calendarDayInSaoPaulo());
}

export function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

/** Soma meses mantendo o dia de vencimento (ajusta para o último dia do mês quando necessário) */
export function addMonthsKeepingDay(date: Date, months: number, dueDay: number): Date {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(dueDay, lastDay), 12));
}

/** Diferença em dias de calendário: b - a */
export function diffInDays(a: Date, b: Date): number {
  return Math.round((toUtcNoon(b).getTime() - toUtcNoon(a).getTime()) / 86_400_000);
}

/** DD/MM/AAAA de uma data de calendário (meio-dia UTC) */
export function formatDateDisplay(date?: Date | string | null): string {
  if (!date) return "-";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "-";
  return parsed.toLocaleDateString("pt-BR", { timeZone: "UTC" });
}

/** "YYYY-MM-DD" para inputs type=date */
export function toDateInputValue(date?: Date | string | null): string {
  if (!date) return "";
  return new Date(date).toISOString().split("T")[0];
}
