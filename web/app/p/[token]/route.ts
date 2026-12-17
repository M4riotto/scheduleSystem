import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { APP_CONFIG } from "@/lib/config/app";
import { paymentService } from "@/lib/services/payment/service";
import { verifyPaymentToken } from "@/lib/services/payment/short-link";

export const dynamic = "force-dynamic";

const INFINITEPAY_HOST = /^https:\/\/([a-z0-9-]+\.)*infinitepay\.io\//i;

function page(title: string, text: string, status: number) {
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>${title}</title></head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#1c1d20;color:#ececec;font-family:Arial,sans-serif;padding:24px">
<div style="max-width:420px;text-align:center"><h1 style="font-size:22px">${title}</h1><p style="color:#a0a3a8">${text}</p>
<p><a href="${APP_CONFIG.url}/portal/faturas" style="display:inline-block;margin-top:12px;background:#5b9bff;color:#08182f;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:bold">Abrir Área do Cliente</a></p></div></body></html>`;
  return new NextResponse(html, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

/** GET /p/FAT-ABC123-assinatura → redireciona para o checkout oficial da InfinitePay */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const code = verifyPaymentToken(decodeURIComponent(token).slice(0, 64));
  if (!code) return page("Link inválido", "Confira se o link foi copiado completo.", 404);

  const invoice = await prisma.invoice.findUnique({ where: { code }, select: { id: true, status: true } });
  if (!invoice) return page("Link inválido", "Fatura não encontrada.", 404);
  if (invoice.status === "PAID") return page("Fatura já paga ✓", "Recebemos o pagamento desta fatura. Obrigado!", 200);
  if (invoice.status === "CANCELLED") return page("Fatura cancelada", "Esta fatura foi cancelada.", 410);

  try {
    // Reaproveita o link existente ou gera um novo (com webhook para a baixa automática)
    const checkoutUrl = await paymentService.getCheckoutLink(invoice.id);
    if (!INFINITEPAY_HOST.test(checkoutUrl)) throw new Error("Link fora do domínio oficial");
    return NextResponse.redirect(checkoutUrl, { status: 302, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[p] Falha ao abrir pagamento:", error);
    return page("Pagamento indisponível", "Tente novamente em alguns minutos ou pague pela Área do Cliente.", 503);
  }
}
