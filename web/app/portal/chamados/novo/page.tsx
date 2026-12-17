import { prisma } from "@/lib/prisma";
import { pageRequireClient } from "@/lib/auth-guards";
import { PageHeading } from "@/app/_components/shared/ui-bits";
import { NewTicketForm } from "./new-ticket-form";

export const metadata = { title: "Novo chamado" };

export default async function NewTicketPage({ searchParams }: { searchParams: Promise<{ projeto?: string }> }) {
  const client = await pageRequireClient();
  const { projeto } = await searchParams;
  const projects = await prisma.project.findMany({
    where: { companyId: client.companyId, status: { not: "CANCELLED" } },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  const defaultProjectId = projects.some((project) => project.id === projeto) ? projeto : "";

  return (
    <>
      <PageHeading title="Novo chamado" description="Quanto mais detalhes (prints, links, passos), mais rápido resolvemos." />
      <NewTicketForm projects={projects} defaultProjectId={defaultProjectId ?? ""} />
    </>
  );
}
