import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { pageRequireAdmin } from "@/lib/auth-guards";
import { normalizeCodeQuery } from "@/lib/utils/codes";
import { searchSchema } from "@/lib/validation/schemas";
import { CodeTag, EmptyState, PageHeading, Section } from "@/app/_components/shared/ui-bits";
import { formatBRL } from "@/lib/utils/format";

export const metadata = { title: "Busca" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await pageRequireAdmin();
  const parsed = searchSchema.safeParse((await searchParams).q ?? "");
  if (!parsed.success) return <EmptyState title="Digite ao menos 2 caracteres para buscar" />;

  const raw = parsed.data;
  const code = normalizeCodeQuery(raw);
  const digits = raw.replace(/\D/g, "");
  const text = { contains: raw, mode: "insensitive" as const };

  const [tickets, invoices, documents, projects, companies] = await Promise.all([
    prisma.ticket.findMany({ where: { OR: [{ code: { contains: code } }, { title: text }] }, include: { company: { select: { name: true } } }, take: 20 }),
    prisma.invoice.findMany({ where: { OR: [{ code: { contains: code } }, { chargeId: raw }, { description: text }] }, include: { company: { select: { id: true, name: true } } }, take: 20 }),
    prisma.document.findMany({ where: { OR: [{ code: { contains: code } }, { title: text }, { sha256: raw.toLowerCase() }, { signedSha256: raw.toLowerCase() }] }, include: { company: { select: { id: true, name: true } } }, take: 20 }),
    prisma.project.findMany({ where: { OR: [{ code: { contains: code } }, { name: text }, { url: text }] }, include: { company: { select: { id: true, name: true } } }, take: 20 }),
    prisma.company.findMany({
      where: { OR: [{ name: text }, { tradeName: text }, { email: text }, ...(digits.length >= 3 ? [{ document: { contains: digits } }] : []), { contacts: { some: { OR: [{ name: text }, { email: text }] } } }] },
      take: 20,
    }),
  ]);

  const total = tickets.length + invoices.length + documents.length + projects.length + companies.length;

  return (
    <>
      <PageHeading title={`Resultados para “${raw}”`} description={`${total} resultado(s)`} />
      {total === 0 && <EmptyState title="Nada encontrado" description="Tente o código completo, ex.: CH-7F3A9C." />}
      {tickets.length > 0 && (
        <Section title="Chamados">
          <ul className="space-y-2 text-sm">{tickets.map((ticket) => (
            <li key={ticket.id}><Link href={`/chamados/${ticket.id}`} className="flex items-center gap-2 hover:underline"><CodeTag code={ticket.code} /> {ticket.title} <span className="text-muted-foreground">· {ticket.company.name}</span></Link></li>
          ))}</ul>
        </Section>
      )}
      {invoices.length > 0 && (
        <Section title="Faturas">
          <ul className="space-y-2 text-sm">{invoices.map((invoice) => (
            <li key={invoice.id}><Link href={`/clientes/${invoice.company.id}`} className="flex items-center gap-2 hover:underline"><CodeTag code={invoice.code} /> {invoice.description} · {formatBRL(invoice.amount)} <span className="text-muted-foreground">· {invoice.company.name}</span></Link></li>
          ))}</ul>
        </Section>
      )}
      {documents.length > 0 && (
        <Section title="Contratos">
          <ul className="space-y-2 text-sm">{documents.map((document) => (
            <li key={document.id}><Link href={`/clientes/${document.company.id}`} className="flex items-center gap-2 hover:underline"><CodeTag code={document.code} /> {document.title} <span className="text-muted-foreground">· {document.company.name}</span></Link></li>
          ))}</ul>
        </Section>
      )}
      {projects.length > 0 && (
        <Section title="Projetos">
          <ul className="space-y-2 text-sm">{projects.map((project) => (
            <li key={project.id}><Link href={`/clientes/${project.company.id}`} className="flex items-center gap-2 hover:underline"><CodeTag code={project.code} /> {project.name} <span className="text-muted-foreground">· {project.company.name}</span></Link></li>
          ))}</ul>
        </Section>
      )}
      {companies.length > 0 && (
        <Section title="Clientes">
          <ul className="space-y-2 text-sm">{companies.map((company) => (
            <li key={company.id}><Link href={`/clientes/${company.id}`} className="hover:underline">{company.name}</Link></li>
          ))}</ul>
        </Section>
      )}
    </>
  );
}
