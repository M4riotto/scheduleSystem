"use client";

import type { LucideIcon } from "lucide-react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export function IconAction({
  icon: Icon,
  title,
  onClick,
  busy,
  danger,
  href,
}: {
  icon: LucideIcon;
  title: string;
  onClick?: () => void;
  busy?: boolean;
  danger?: boolean;
  href?: string;
}) {
  const className = cn(
    "inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50",
    danger && "hover:bg-destructive/10 hover:text-destructive",
  );
  if (href) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" title={title} aria-label={title} className={className}>
        <Icon className="size-4" />
      </a>
    );
  }
  return (
    <button type="button" title={title} aria-label={title} onClick={onClick} disabled={busy} className={className}>
      {busy ? <Loader2 className="size-4 animate-spin" /> : <Icon className="size-4" />}
    </button>
  );
}

export function confirmAction(message: string): boolean {
  return typeof window !== "undefined" && window.confirm(message);
}
