import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAnyUser } from "@/lib/auth-guards";
import { signedDownloadUrl } from "@/lib/services/storage/cloudinary";

export const dynamic = "force-dynamic";

/** Download protegido de anexos de chamados (respeita notas internas) */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  let access: Awaited<ReturnType<typeof requireAnyUser>>;
  try {
    access = await requireAnyUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const attachment = await prisma.ticketAttachment.findUnique({
    where: { id },
    include: { message: { select: { isInternal: true, ticket: { select: { companyId: true } } } } },
  });
  const denied =
    !attachment ||
    (access.kind === "CLIENT" &&
      (attachment.message.ticket.companyId !== access.user.companyId || attachment.message.isInternal));
  if (denied) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const response = NextResponse.redirect(signedDownloadUrl(attachment.publicId, attachment.resource));
  response.headers.set("Cache-Control", "no-store");
  return response;
}
