import { pageRequireAdmin } from "@/lib/auth-guards";
import { SidebarProvider, SidebarTrigger } from "@/app/_components/ui/sidebar";
import { Separator } from "@/app/_components/ui/separator";
import { AdminSidebar } from "./_components/admin-sidebar";
import { GlobalSearch } from "./_components/global-search";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await pageRequireAdmin();

  return (
    <div className="flex min-h-screen w-full">
      <SidebarProvider>
        <AdminSidebar userName={user.name} userEmail={user.email} />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-background/90 px-4 backdrop-blur md:px-6">
            <SidebarTrigger className="-ml-1 text-muted-foreground hover:text-foreground" />
            <Separator orientation="vertical" className="h-4" />
            <GlobalSearch />
          </header>
          <main className="flex-1">
            <div className="mx-auto w-full max-w-[1400px] space-y-6 p-4 md:p-8">{children}</div>
          </main>
        </div>
      </SidebarProvider>
    </div>
  );
}
