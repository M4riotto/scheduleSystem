import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { env } from "@/lib/env";
import { safeEqual } from "@/lib/utils/codes";
import { paymentService } from "@/lib/services/payment/service";

export const dynamic = "force-dynamic";

const scalar = z.union([z.string(), z.number()]).transform((value) => String(value).trim()).optional();
const fieldsSchema = z
  .object({
    order_nsu: scalar,
    transaction_nsu: scalar,
    invoice_slug: scalar,
    slug: scalar,
  })
  .loose();

/**
 * Webhook da InfinitePay — POST /api/webhooks/infinitepay?secret=...
 *
 * 1. Exige o secret configurado (INFINITEPAY_WEBHOOK_SECRET) — sem ele, recusa tudo.
 * 2. O corpo do webhook NÃO é prova de pagamento: a baixa só ocorre depois de
 *    confirmar pagamento e valor direto na API da InfinitePay (payment_check).
 */
export async function POST(request: NextRequest) {
  const configured = env().INFINITEPAY_WEBHOOK_SECRET.trim();
  const received = request.nextUrl.searchParams.get("secret")?.trim() || "";
  if (!configured || !safeEqual(received, configured)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const raw = await request.text();
  if (raw.length > 50_000) return NextResponse.json({ error: "Payload too large" }, { status: 413 });

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const root = fieldsSchema.safeParse(payload);
  const nestedSource =
    typeof payload === "object" && payload !== null
      ? ((payload as Record<string, unknown>).data ?? (payload as Record<string, unknown>).order)
      : undefined;
  const nested = fieldsSchema.safeParse(nestedSource ?? {});
  const pick = (key: "order_nsu" | "transaction_nsu" | "invoice_slug" | "slug") =>
    (root.success ? root.data[key] : undefined) || (nested.success ? nested.data[key] : undefined) || undefined;

  const orderNsu = pick("order_nsu");
  if (!orderNsu || orderNsu.length > 100) return NextResponse.json({ error: "Missing order_nsu" }, { status: 400 });

  try {
    const result = await paymentService.confirmGatewayPayment({
      orderNsu,
      transactionNsu: pick("transaction_nsu"),
      slug: pick("invoice_slug") || pick("slug"),
    });
    console.log(`[InfinitePay webhook] ${orderNsu}: ${result.reason}`);
    // 200 mesmo quando não confirmado, para não haver reenvio de algo que não muda
    return NextResponse.json({ received: true, confirmed: result.confirmed });
  } catch (error) {
    console.error("[InfinitePay webhook] Erro:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 }); // a InfinitePay tenta de novo
  }
}

export function GET() {
  return NextResponse.json({ ok: true });
}
