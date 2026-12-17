import Link from "next/link";
import { pageRequireClient } from "@/lib/auth-guards";
import { APP_CONFIG } from "@/lib/config/app";
import { BrandMark } from "@/app/_components/shared/brand";
import { PortalNav } from "./_components/portal-nav";

export const metadata = { title: "Área do Cliente" };

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const client = await pageRequireClient();
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
          <Link href="/portal"><BrandMark /></Link>
          <PortalNav userName={client.name} companyName={client.companyName} />
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:py-8">{children}</main>
      <footer className="border-t border-border py-5 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} {APP_CONFIG.name}
        {APP_CONFIG.supportEmail && <> · {APP_CONFIG.supportEmail}</>}
      </footer>
    </div>
  );
}
