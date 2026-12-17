"use client";

import { useState } from "react";
import { Button } from "@/app/_components/ui/button";
import { FormField, NativeSelect } from "@/app/_components/shared/form";
import { Section } from "@/app/_components/shared/ui-bits";
import { useAction } from "@/hooks/use-action";
import { updateTicketAction } from "../../_actions/tickets";
import { TICKET_PRIORITY_LABEL, TICKET_STATUS_LABEL } from "@/lib/labels";

export function TicketControls({ ticketId, status, priority }: { ticketId: string; status: string; priority: string }) {
  const [nextStatus, setNextStatus] = useState(status);
  const [nextPriority, setNextPriority] = useState(priority);
  const { run, pending } = useAction();

  return (
    <Section title="Atualizar">
      <div className="space-y-3">
        <FormField label="Status">
          <NativeSelect value={nextStatus} onChange={(event) => setNextStatus(event.target.value)}>
            {Object.entries(TICKET_STATUS_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </NativeSelect>
        </FormField>
        <FormField label="Prioridade">
          <NativeSelect value={nextPriority} onChange={(event) => setNextPriority(event.target.value)}>
            {Object.entries(TICKET_PRIORITY_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </NativeSelect>
        </FormField>
        <p className="text-[11px] text-muted-foreground">O cliente é avisado no WhatsApp quando o status muda.</p>
        <Button className="w-full" disabled={pending || (nextStatus === status && nextPriority === priority)}
          onClick={() => run(() => updateTicketAction({ ticketId, status: nextStatus, priority: nextPriority }))}>
          Salvar
        </Button>
      </div>
    </Section>
  );
}
