"use client";

import { useState } from "react";
import { Ban, CheckCircle2, Link2, RefreshCw, Send } from "lucide-react";
import { IconAction, confirmAction } from "./icon-action";
import { useAction } from "@/hooks/use-action";
import { cancelInvoiceAction, getInvoiceLinkAction, markInvoicePaidAction, resendInvoiceAction, syncInvoiceAction } from "../../_actions/invoices";
import { toast } from "@/app/_components/ui/toast";
import { FormDialog } from "@/app/_components/shared/form-dialog";
import { FormField, NativeSelect } from "@/app/_components/shared/form";
import { Input } from "@/app/_components/ui/input";
import { Button } from "@/app/_components/ui/button";
import { PAYMENT_METHOD_LABEL } from "@/lib/labels";
import { calendarDayInSaoPaulo } from "@/lib/utils/date";

export function InvoiceActions({ invoiceId, status }: { invoiceId: string; status: string }) {
  const { run, busyKey, pending } = useAction();
  const [paying, setPaying] = useState(false);
  const isOpen = status === "PENDING" || status === "OVERDUE";
  if (!isOpen) return null;

  return (
    <div className="flex items-center justify-end gap-0.5">
      <IconAction icon={Link2} title="Copiar link de pagamento" busy={busyKey === "link"}
        onClick={() => run(() => getInvoiceLinkAction(invoiceId), {
          key: "link",
          refresh: false,
          onSuccess: async ({ url }) => {
            await navigator.clipboard.writeText(url).catch(() => {});
            toast.success("Link copiado", { description: url });
          },
        })} />
      <IconAction icon={Send} title="Enviar cobrança no WhatsApp" busy={busyKey === "send"}
        onClick={() => run(() => resendInvoiceAction(invoiceId), { key: "send" })} />
      <IconAction icon={RefreshCw} title="Consultar pagamento na InfinitePay" busy={busyKey === "sync"}
        onClick={() => run(() => syncInvoiceAction(invoiceId), {
          key: "sync",
          onSuccess: (result) => (result.confirmed ? toast.success("Pagamento confirmado!") : toast.info(result.reason)),
        })} />
      <IconAction icon={CheckCircle2} title="Registrar pagamento manual" onClick={() => setPaying(true)} />
      <IconAction icon={Ban} title="Cancelar fatura" danger busy={busyKey === "cancel"}
        onClick={() => confirmAction("Cancelar esta fatura?") && run(() => cancelInvoiceAction(invoiceId), { key: "cancel" })} />

      <FormDialog open={paying} onOpenChange={setPaying} title="Registrar pagamento" description="Use para pagamentos recebidos fora da InfinitePay.">
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const formData = new FormData(event.currentTarget);
            run(() => markInvoicePaidAction({ invoiceId, method: formData.get("method"), paidDate: formData.get("paidDate") }), {
              onSuccess: () => setPaying(false),
            });
          }}
        >
          <FormField label="Forma de pagamento">
            <NativeSelect name="method" defaultValue="PIX">
              {Object.entries(PAYMENT_METHOD_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </NativeSelect>
          </FormField>
          <FormField label="Data do pagamento"><Input type="date" name="paidDate" defaultValue={calendarDayInSaoPaulo()} required /></FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPaying(false)}>Cancelar</Button>
            <Button type="submit" disabled={pending}>Confirmar</Button>
          </div>
        </form>
      </FormDialog>
    </div>
  );
}
