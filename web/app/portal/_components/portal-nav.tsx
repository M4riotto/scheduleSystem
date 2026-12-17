"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/portal", label: "Início" },
  { href: "/portal/faturas", label: "Faturas" },
  { href: "/portal/contratos", label: "Contratos" },
  { href: "/portal/chamados", label: "Chamados" },
];

export function PortalNav({ userName, companyName }: { userName: string; companyName: string }) {
  const pathname = usePathname();
  const router = useRouter();
  return (
    <div className="flex items-center gap-1 sm:gap-4">
      <nav className="flex gap-0.5 overflow-x-auto">
        {LINKS.map((link) => {
          const active = link.href === "/portal" ? pathname === "/portal" : pathname.startsWith(link.href);
          return (
            <Link key={link.href} href={link.href}
              className={cn("whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm transition-colors", active ? "bg-muted font-medium" : "text-muted-foreground hover:text-foreground")}>
              {link.label}
            </Link>
          );
        })}
      </nav>
      <div className="hidden text-right md:block">
        <p className="text-sm font-medium leading-tight">{userName}</p>
        <p className="text-xs text-muted-foreground">{companyName}</p>
      </div>
      <button type="button" title="Sair" aria-label="Sair"
        onClick={async () => { await authClient.signOut().catch(() => {}); router.replace("/login"); router.refresh(); }}
        className="rounded-lg p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
        <LogOut className="size-4" />
      </button>
    </div>
  );
}
