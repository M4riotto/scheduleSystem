import Link from "next/link";
import { pageRequireClient } from "@/lib/auth-guards";
import { APP_CONFIG } from "@/lib/config/app";
import { BrandIcon, BrandMark } from "@/app/_components/shared/brand";
import { PortalNav } from "./_components/portal-nav";

export const metadata = { title: "Área do Cliente" };

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const client = await pageRequireClient();
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
          <Link href="/portal" aria-label="Início da Área do Cliente">
            <BrandMark className="hidden sm:inline-flex" />
            <BrandMark compact className="sm:hidden" />
          </Link>
          <PortalNav userName={client.name} companyName={client.companyName} />
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:py-8">{children}</main>
      <footer className="flex items-center justify-center gap-2 border-t border-border py-5 text-xs text-muted-foreground">
        <BrandIcon className="size-4 opacity-70" />
        <span>© {new Date().getFullYear()}</span>
        {APP_CONFIG.supportEmail && <span>· {APP_CONFIG.supportEmail}</span>}
      </footer>
    </div>
  );
}
