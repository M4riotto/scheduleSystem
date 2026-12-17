import Link from "next/link";
import { Plus } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { pageRequireClient } from "@/lib/auth-guards";
import { formatDateTime } from "@/lib/utils/format";
import { TICKET_STATUS_LABEL, TICKET_STATUS_TONE, TICKET_TYPE_LABEL } from "@/lib/labels";
import { CodeTag, EmptyState, PageHeading } from "@/app/_components/shared/ui-bits";
import { StatusBadge } from "@/app/_components/shared/status-badge";
import { buttonVariants } from "@/app/_components/ui/button";

export const metadata = { title: "Chamados" };

export default async function PortalTicketsPage() {
  const client = await pageRequireClient();
  const tickets = await prisma.ticket.findMany({
    where: { companyId: client.companyId },
    include: { project: { select: { name: true } }, _count: { select: { messages: { where: { isInternal: false } } } } },
    orderBy: { updatedAt: "desc" },
    take: 100,
  });

  return (
    <>
      <PageHeading title="Chamados" description="Peça alterações, relate problemas ou tire dúvidas. Guarde o protocolo para consultar depois."
        actions={<Link href="/portal/chamados/novo" className={buttonVariants({ size: "sm" })}><Plus className="size-4" /> Novo chamado</Link>} />
      {tickets.length === 0 ? <EmptyState title="Você ainda não abriu chamados" /> : (
        <div className="divide-y divide-border rounded-2xl border border-border bg-card">
          {tickets.map((ticket) => (
            <Link key={ticket.id} href={`/portal/chamados/${ticket.id}`} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm hover:bg-muted/40">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-medium"><CodeTag code={ticket.code} /> {ticket.title}</p>
                <p className="text-xs text-muted-foreground">
                  {TICKET_TYPE_LABEL[ticket.type]}{ticket.project ? ` · ${ticket.project.name}` : ""} · {formatDateTime(ticket.createdAt)} · {ticket._count.messages} mensagem(ns)
                </p>
              </div>
              <StatusBadge value={ticket.status} labels={TICKET_STATUS_LABEL} tones={TICKET_STATUS_TONE} />
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
