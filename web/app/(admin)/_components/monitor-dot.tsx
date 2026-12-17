import type { MonitorState } from "@prisma/client";
import { cn } from "@/lib/utils";

export function MonitorDot({ state }: { state: MonitorState }) {
  const label = state === "UP" ? "No ar" : state === "DOWN" ? "Fora do ar" : "Sem verificação";
  return (
    <span title={label} aria-label={label} className={cn("inline-block size-2.5 shrink-0 rounded-full",
      state === "UP" && "bg-success", state === "DOWN" && "bg-destructive animate-pulse", state === "UNKNOWN" && "bg-muted-foreground/40")} />
  );
}
