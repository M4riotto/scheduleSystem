import { Download, FileCheck2 } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { pageRequireClient } from "@/lib/auth-guards";
import { env } from "@/lib/env";
import { formatDateTime } from "@/lib/utils/format";
import { DOCUMENT_STATUS_LABEL, DOCUMENT_STATUS_TONE, DOCUMENT_TYPE_LABEL } from "@/lib/labels";
import { CodeTag, EmptyState, PageHeading } from "@/app/_components/shared/ui-bits";
import { StatusBadge } from "@/app/_components/shared/status-badge";
import { SignDocumentButton } from "./sign-dialog";

export const metadata = { title: "Contratos" };

export default async function PortalDocumentsPage() {
  const client = await pageRequireClient();
  const documents = await prisma.document.findMany({
    where: { companyId: client.companyId, status: { not: "CANCELLED" } },
    include: { project: { select: { name: true } }, signature: { select: { signerName: true, signedAt: true } } },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
  });
  const requireOtp = env().SIGNATURE_REQUIRE_OTP;

  return (
    <>
      <PageHeading title="Contratos e documentos" description="Leia e assine eletronicamente. Os arquivos ficam guardados aqui com segurança." />
      {documents.length === 0 ? <EmptyState title="Nenhum documento" /> : (
        <div className="divide-y divide-border rounded-2xl border border-border bg-card">
          {documents.map((document) => (
            <div key={document.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-medium"><CodeTag code={document.code} /> {document.title}</p>
                <p className="text-xs text-muted-foreground">
                  {DOCUMENT_TYPE_LABEL[document.type]}{document.project ? ` · ${document.project.name}` : ""}
                  {document.signature && ` · Assinado por ${document.signature.signerName} em ${formatDateTime(document.signature.signedAt)}`}
                </p>
                <p className="font-mono text-[10px] text-muted-foreground" title={document.sha256}>SHA-256 {document.sha256.slice(0, 24)}…</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge value={document.status} labels={DOCUMENT_STATUS_LABEL} tones={DOCUMENT_STATUS_TONE} />
                <a href={`/api/files/document/${document.id}?kind=original`} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs hover:bg-muted"><Download className="size-3.5" /> Original</a>
                {document.signedPublicId && (
                  <a href={`/api/files/document/${document.id}?kind=signed`} target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-success hover:bg-muted"><FileCheck2 className="size-3.5" /> Assinado</a>
                )}
                {document.status === "PENDING_SIGNATURE" && (
                  <SignDocumentButton documentId={document.id} title={document.title} signerName={client.name} requireOtp={requireOtp} />
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
