import type { Prisma, TicketStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { pageRequireAdmin } from "@/lib/auth-guards";
import { getCompanyOptions } from "@/lib/queries";
import { TICKET_STATUS_LABEL } from "@/lib/labels";
import { PageHeading } from "@/app/_components/shared/ui-bits";
import { NewButton } from "../_components/new-button";
import { ListFilter } from "../_components/list-filter";
import { TicketsTable } from "../_components/tables";

export const metadata = { title: "Chamados" };

export default async function TicketsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  await pageRequireAdmin();
  const { q = "", status = "" } = await searchParams;
  const query = q.trim().slice(0, 80);
  const where: Prisma.TicketWhereInput = {
    ...(status in TICKET_STATUS_LABEL
      ? { status: status as TicketStatus }
      : { status: { in: ["OPEN", "IN_PROGRESS", "WAITING_CLIENT"] } }),
    ...(query ? { OR: [
      { code: { contains: query.toUpperCase() } },
      { title: { contains: query, mode: "insensitive" } },
      { company: { name: { contains: query, mode: "insensitive" } } },
    ] } : {}),
  };
  const [tickets, companies] = await Promise.all([
    prisma.ticket.findMany({
      where,
      include: { company: { select: { id: true, name: true } }, project: { select: { name: true } } },
      orderBy: [{ status: "asc" }, { slaDueAt: "asc" }],
      take: 300,
    }),
    getCompanyOptions(),
  ]);
  return (
    <>
      <PageHeading title="Chamados" description="Pedidos de alteração, erros e dúvidas. Sem filtro, mostra só os abertos."
        actions={<NewButton kind="ticket" companies={companies} />} />
      <ListFilter placeholder="Buscar por protocolo CH-…, assunto ou cliente" statusOptions={TICKET_STATUS_LABEL} />
      <TicketsTable tickets={tickets} />
    </>
  );
}
