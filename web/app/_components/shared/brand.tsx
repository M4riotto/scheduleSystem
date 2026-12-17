import { APP_CONFIG } from "@/lib/config/app";
import { cn } from "@/lib/utils";

/**
 * Marca ClientDesk
 * Símbolo: um "C" aberto (o espaço de atendimento) envolvendo um ponto (o cliente no centro).
 * Logotipo: símbolo + "client" (peso médio) + "desk" (negrito). O nome já está no logo,
 * por isso não repetimos o nome em texto ao lado dele.
 */

/** Só o símbolo. tone="brand": quadrado azul; "inverse": quadrado branco (sobre fundos escuros/azuis) */
export function BrandIcon({ className, tone = "brand" }: { className?: string; tone?: "brand" | "inverse" }) {
  const inverse = tone === "inverse";
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8 shrink-0", className)}>
      <rect width="32" height="32" rx="8" className={inverse ? "fill-white" : "fill-primary"} />
      <path
        d="M22.01 9.99a8.5 8.5 0 1 0 0 12.02"
        fill="none"
        strokeWidth="3.4"
        strokeLinecap="round"
        className={inverse ? "stroke-[#1d4ed8]" : "stroke-primary-foreground"}
      />
      <circle cx="16" cy="16" r="2.7" className={inverse ? "fill-[#1d4ed8]" : "fill-primary-foreground"} />
    </svg>
  );
}

/** Nome desenhado como logotipo (parte do logo, não texto solto) */
function Wordmark({ className, inverse }: { className?: string; inverse?: boolean }) {
  return (
    <span aria-hidden="true" className={cn("font-heading text-[1.2rem] leading-none tracking-[-0.03em]", inverse ? "text-white" : "text-foreground", className)}>
      <span className="font-medium">client</span>
      <span className="font-bold">desk</span>
    </span>
  );
}

/** Logo completo (símbolo + logotipo). compact = só o símbolo */
export function BrandMark({
  className,
  compact = false,
  tone = "brand",
}: {
  className?: string;
  compact?: boolean;
  tone?: "brand" | "inverse";
}) {
  return (
    <span role="img" aria-label={APP_CONFIG.name} className={cn("inline-flex items-center gap-2.5", className)}>
      <BrandIcon tone={tone} />
      {!compact && <Wordmark inverse={tone === "inverse"} />}
    </span>
  );
}

/** Só o traço do símbolo (sem o quadrado), na cor do texto — para marcas d'água */
export function BrandSymbol({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("shrink-0", className)}>
      <path d="M22.01 9.99a8.5 8.5 0 1 0 0 12.02" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" />
      <circle cx="16" cy="16" r="2.7" fill="currentColor" />
    </svg>
  );
}
