import type { DocumentStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { pageRequireAdmin } from "@/lib/auth-guards";
import { getCompanyOptions } from "@/lib/queries";
import { DOCUMENT_STATUS_LABEL } from "@/lib/labels";
import { PageHeading } from "@/app/_components/shared/ui-bits";
import { NewButton } from "../_components/new-button";
import { ListFilter } from "../_components/list-filter";
import { DocumentsTable } from "../_components/tables";

export const metadata = { title: "Contratos" };

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  await pageRequireAdmin();
  const { q = "", status = "" } = await searchParams;
  const query = q.trim().slice(0, 80);
  const where: Prisma.DocumentWhereInput = {
    ...(status in DOCUMENT_STATUS_LABEL ? { status: status as DocumentStatus } : {}),
    ...(query ? { OR: [
      { code: { contains: query.toUpperCase() } },
      { title: { contains: query, mode: "insensitive" } },
      { sha256: { startsWith: query.toLowerCase() } },
      { company: { name: { contains: query, mode: "insensitive" } } },
    ] } : {}),
  };
  const [documents, companies] = await Promise.all([
    prisma.document.findMany({
      where,
      include: {
        company: { select: { id: true, name: true } },
        project: { select: { name: true } },
        signature: { select: { signerName: true, signedAt: true, ip: true, otpVerified: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 300,
    }),
    getCompanyOptions(),
  ]);
  return (
    <>
      <PageHeading title="Contratos e documentos" description="Arquivos privados, assinatura eletrônica com código no WhatsApp e hash SHA-256."
        actions={<NewButton kind="document" companies={companies} />} />
      <ListFilter placeholder="Buscar por código CTR-…, título, hash ou cliente" statusOptions={DOCUMENT_STATUS_LABEL} />
      <DocumentsTable documents={documents} />
    </>
  );
}
