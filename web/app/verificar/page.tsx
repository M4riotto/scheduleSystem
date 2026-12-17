import { prisma } from "@/lib/prisma";
import { normalizeCodeQuery } from "@/lib/utils/codes";
import { formatDateTime } from "@/lib/utils/format";
import { AuthShell } from "@/app/_components/shared/auth-shell";
import { HashChecker } from "./hash-checker";

export const metadata = { title: "Verificar documento" };

/** Iniciais do signatário — não expõe o nome completo publicamente */
function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).map((part) => `${part[0].toUpperCase()}.`).join(" ");
}

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ codigo?: string }> }) {
  const raw = (await searchParams).codigo ?? "";
  const code = raw ? normalizeCodeQuery(raw.slice(0, 20)) : "";
  const document = /^CTR-[A-Z0-9]{4,10}$/.test(code)
    ? await prisma.document.findUnique({
        where: { code },
        select: { code: true, status: true, sha256: true, signedSha256: true, signature: { select: { signerName: true, signedAt: true, otpVerified: true } } },
      })
    : null;

  return (
    <AuthShell title="Verificar documento" description="Confira se um documento assinado é autêntico e não foi alterado.">
      <form className="mb-4 flex gap-2" method="get">
        <input name="codigo" defaultValue={code} placeholder="CTR-XXXXXX" maxLength={20}
          className="h-9 flex-1 rounded-xl border border-input bg-input/30 px-3 font-mono text-sm uppercase outline-none" />
        <button className="rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground">Consultar</button>
      </form>

      {code && !document && <p className="text-sm text-destructive">Documento não encontrado.</p>}

      {document && (
        <div className="space-y-3 text-sm">
          {document.status === "SIGNED" && document.signature ? (
            <>
              <p className="font-semibold text-success">✓ Documento assinado eletronicamente</p>
              <dl className="space-y-1.5 text-xs">
                <div><dt className="text-muted-foreground">Código</dt><dd className="font-mono">{document.code}</dd></div>
                <div><dt className="text-muted-foreground">Signatário</dt><dd>{initials(document.signature.signerName)}</dd></div>
                <div><dt className="text-muted-foreground">Data</dt><dd>{formatDateTime(document.signature.signedAt)}</dd></div>
                <div><dt className="text-muted-foreground">Autenticação</dt><dd>{document.signature.otpVerified ? "Login + código no WhatsApp" : "Login"}</dd></div>
                <div><dt className="text-muted-foreground">SHA-256 original</dt><dd className="break-all font-mono">{document.sha256}</dd></div>
                {document.signedSha256 && <div><dt className="text-muted-foreground">SHA-256 do PDF assinado</dt><dd className="break-all font-mono">{document.signedSha256}</dd></div>}
              </dl>
              <HashChecker originalHash={document.sha256} signedHash={document.signedSha256} />
            </>
          ) : (
            <p className="text-warning">Este documento ainda não foi assinado.</p>
          )}
        </div>
      )}
    </AuthShell>
  );
}
