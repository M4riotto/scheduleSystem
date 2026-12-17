import type { Prisma, ProjectStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { pageRequireAdmin } from "@/lib/auth-guards";
import { getCompanyOptions } from "@/lib/queries";
import { PROJECT_STATUS_LABEL } from "@/lib/labels";
import { PageHeading } from "@/app/_components/shared/ui-bits";
import { NewButton } from "../_components/new-button";
import { ListFilter } from "../_components/list-filter";
import { ProjectsTable } from "../_components/tables";

export const metadata = { title: "Projetos" };

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  await pageRequireAdmin();
  const { q = "", status = "" } = await searchParams;
  const query = q.trim().slice(0, 80);
  const where: Prisma.ProjectWhereInput = {
    ...(status in PROJECT_STATUS_LABEL ? { status: status as ProjectStatus } : {}),
    ...(query ? { OR: [
      { name: { contains: query, mode: "insensitive" } },
      { code: { contains: query.toUpperCase() } },
      { url: { contains: query, mode: "insensitive" } },
      { company: { name: { contains: query, mode: "insensitive" } } },
    ] } : {}),
  };
  const [projects, companies] = await Promise.all([
    prisma.project.findMany({ where, include: { company: { select: { id: true, name: true } } }, orderBy: [{ company: { name: "asc" } }, { name: "asc" }], take: 300 }),
    getCompanyOptions(),
  ]);
  return (
    <>
      <PageHeading title="Projetos" description="Serviços contratados, links, valores combinados e recorrência." actions={<NewButton kind="project" companies={companies} />} />
      <ListFilter placeholder="Buscar por projeto, código, link ou cliente" statusOptions={PROJECT_STATUS_LABEL} />
      <ProjectsTable projects={projects} companies={companies} />
    </>
  );
}
