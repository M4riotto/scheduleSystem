import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAnyUser } from "@/lib/auth-guards";
import { signedDownloadUrl } from "@/lib/services/storage/cloudinary";

export const dynamic = "force-dynamic";

/**
 * Download protegido de documentos.
 * Confere sessão + dono do documento e só então redireciona para uma
 * URL assinada do Cloudinary que expira em 5 minutos.
 *   ?kind=original | signed | signature
 */
export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  let access: Awaited<ReturnType<typeof requireAnyUser>>;
  try {
    access = await requireAnyUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const document = await prisma.document.findUnique({
    where: { id },
    include: { signature: { select: { signaturePublicId: true } } },
  });
  if (!document || (access.kind === "CLIENT" && document.companyId !== access.user.companyId)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const kind = request.nextUrl.searchParams.get("kind") || "original";
  let publicId: string | null | undefined = document.filePublicId;
  if (kind === "signed") publicId = document.signedPublicId;
  if (kind === "signature") publicId = access.kind === "ADMIN" ? document.signature?.signaturePublicId : null;
  if (!publicId) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const response = NextResponse.redirect(signedDownloadUrl(publicId, document.fileResource));
  response.headers.set("Cache-Control", "no-store");
  return response;
}
