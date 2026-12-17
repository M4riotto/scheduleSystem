"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/app/_components/theme-provider";
import { useIsHydrated } from "@/hooks/use-is-hydrated";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const hydrated = useIsHydrated();
  const isDark = !hydrated || theme === "dark";
  // Mostra a ação (para onde o clique leva), não o estado atual
  const Icon = isDark ? Sun : Moon;
  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      <Icon className="size-4" strokeWidth={1.75} />
      {isDark ? "Usar modo claro" : "Usar modo escuro"}
    </button>
  );
}
