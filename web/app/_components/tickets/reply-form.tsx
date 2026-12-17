"use client";

import { useRef, useState } from "react";
import { Send } from "lucide-react";
import { Button } from "@/app/_components/ui/button";
import { Input } from "@/app/_components/ui/input";
import { NativeSelect, Textarea } from "@/app/_components/shared/form";
import { useAction } from "@/hooks/use-action";
import { TICKET_STATUS_LABEL } from "@/lib/labels";

type ReplyResult = { success: true; data: null; message?: string } | { success: false; error: string };

export function TicketReplyForm({
  ticketId,
  action,
  isAdmin,
  disabled,
}: {
  ticketId: string;
  action: (formData: FormData) => Promise<ReplyResult>;
  isAdmin: boolean;
  disabled?: boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [internal, setInternal] = useState(false);
  const { run, pending } = useAction();

  if (disabled) {
    return <p className="rounded-xl bg-muted/40 p-3 text-center text-xs text-muted-foreground">Chamado finalizado. Para um novo pedido, abra outro chamado.</p>;
  }

  return (
    <form
      ref={formRef}
      className="space-y-3 rounded-2xl border border-border bg-card p-4"
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        formData.set("ticketId", ticketId);
        formData.set("isInternal", String(internal));
        run(() => action(formData), { onSuccess: () => formRef.current?.reset() });
      }}
    >
      <Textarea name="body" required maxLength={5000} placeholder={internal ? "Nota interna (o cliente não vê)…" : "Escreva sua resposta…"} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <Input name="files" type="file" multiple className="h-9 max-w-xs text-xs" />
          {isAdmin && (
            <>
              <label className="flex items-center gap-1.5 text-xs">
                <input type="checkbox" checked={internal} onChange={(event) => setInternal(event.target.checked)} className="accent-primary" />
                Nota interna
              </label>
              <NativeSelect name="newStatus" defaultValue="" className="h-9 w-48 text-xs">
                <option value="">Status automático</option>
                {Object.entries(TICKET_STATUS_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </NativeSelect>
            </>
          )}
        </div>
        <Button type="submit" disabled={pending}><Send className="size-4" /> {pending ? "Enviando..." : "Enviar"}</Button>
      </div>
    </form>
  );
}
