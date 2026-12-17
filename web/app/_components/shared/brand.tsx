import { APP_CONFIG } from "@/lib/config/app";
import { cn } from "@/lib/utils";

export function BrandMark({ className, compact = false }: { className?: string; compact?: boolean }) {
  const initials = APP_CONFIG.shortName.slice(0, 2).toUpperCase();
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary text-xs font-black text-primary-foreground">
        {initials}
      </span>
      {!compact && (
        <span className="truncate font-heading text-base font-bold tracking-tight">{APP_CONFIG.name}</span>
      )}
    </div>
  );
}
