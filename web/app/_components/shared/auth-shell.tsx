import { BrandMark } from "./brand";
import { APP_CONFIG } from "@/lib/config/app";

export function AuthShell({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-5 py-10">
      {/* Luz roxa discreta no topo da página */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px] bg-[radial-gradient(ellipse_at_top,color-mix(in_oklab,var(--primary)_10%,transparent),transparent_70%)]" />
      <div className="w-full max-w-md">
        <BrandMark className="mb-8" />
        <div className="mb-6 space-y-1.5">
          <h1 className="font-heading text-2xl font-bold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card/90 p-6 shadow-xl shadow-black/20 backdrop-blur">{children}</div>
        <p className="mt-6 text-center text-xs text-muted-foreground">{APP_CONFIG.tagline}</p>
      </div>
    </main>
  );
}
