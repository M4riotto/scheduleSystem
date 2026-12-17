import "server-only";
import { prisma } from "@/lib/prisma";

/** Lista de clientes + projetos para os selects dos formulários do admin */
export async function getCompanyOptions() {
  const companies = await prisma.company.findMany({
    where: { status: { not: "INACTIVE" } },
    orderBy: { name: "asc" },
    select: { id: true, name: true, projects: { select: { id: true, name: true }, orderBy: { name: "asc" } } },
  });
  return companies;
}
