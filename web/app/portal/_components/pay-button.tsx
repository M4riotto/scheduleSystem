"use client";

import { CreditCard } from "lucide-react";
import { Button } from "@/app/_components/ui/button";
import { useAction } from "@/hooks/use-action";
import { payInvoiceAction } from "../_actions";

export function PayButton({ invoiceId }: { invoiceId: string }) {
  const { run, pending } = useAction();
  return (
    <Button size="sm" disabled={pending}
      onClick={() => run(() => payInvoiceAction(invoiceId), {
        refresh: false,
        onSuccess: ({ url }) => {
          // Só redireciona para o domínio oficial da InfinitePay
          if (/^https:\/\/([a-z0-9-]+\.)*infinitepay\.io\//i.test(url)) window.location.href = url;
        },
      })}>
      <CreditCard className="size-4" /> {pending ? "Abrindo..." : "Pagar (Pix ou cartão)"}
    </Button>
  );
}
