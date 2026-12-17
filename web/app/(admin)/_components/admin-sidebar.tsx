"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Building2,
  CalendarClock,
  FileSignature,
  FolderKanban,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  MessageSquare,
  Receipt,
  type LucideIcon,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/app/_components/ui/sidebar";
import { authClient } from "@/lib/auth-client";
import { BrandMark } from "@/app/_components/shared/brand";
import { ThemeToggle } from "@/app/_components/shared/theme-toggle";

const NAV: { title: string; href: string; icon: LucideIcon }[] = [
  { title: "Painel", href: "/painel", icon: LayoutDashboard },
  { title: "Clientes", href: "/clientes", icon: Building2 },
  { title: "Projetos", href: "/projetos", icon: FolderKanban },
  { title: "Faturas", href: "/faturas", icon: Receipt },
  { title: "Contratos", href: "/contratos", icon: FileSignature },
  { title: "Chamados", href: "/chamados", icon: LifeBuoy },
  { title: "Monitoramento", href: "/monitoramento", icon: Activity },
  { title: "WhatsApp", href: "/whatsapp", icon: MessageSquare },
  { title: "Automações", href: "/automacoes", icon: CalendarClock },
];

export function AdminSidebar({ userName, userEmail }: { userName: string; userEmail: string }) {
  const pathname = usePathname();
  const router = useRouter();

  async function signOut() {
    await authClient.signOut().catch(() => {});
    router.replace("/login");
    router.refresh();
  }

  return (
    <Sidebar collapsible="icon" className="border-r border-sidebar-border">
      <SidebarHeader className="flex h-14 flex-row items-center border-b border-sidebar-border px-3">
        <BrandMark className="group-data-[collapsible=icon]:hidden" />
        <BrandMark compact className="hidden group-data-[collapsible=icon]:flex" />
      </SidebarHeader>
      <SidebarContent className="px-2 py-3">
        <SidebarMenu className="gap-0.5">
          {NAV.map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <SidebarMenuItem key={item.href}>
                <SidebarMenuButton render={<Link href={item.href} />} tooltip={item.title} isActive={isActive} className="h-9 gap-2.5">
                  <Icon className="size-4 shrink-0" strokeWidth={1.75} />
                  <span className="group-data-[collapsible=icon]:hidden">{item.title}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarContent>
      <SidebarFooter className="gap-2 border-t border-sidebar-border p-2">
        <div className="group-data-[collapsible=icon]:hidden">
          <ThemeToggle />
        </div>
        <div className="flex items-center gap-2 px-1 group-data-[collapsible=icon]:hidden">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{userName}</p>
            <p className="truncate text-xs text-muted-foreground">{userEmail}</p>
          </div>
          <button
            type="button"
            onClick={signOut}
            title="Sair"
            className="rounded-lg p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
