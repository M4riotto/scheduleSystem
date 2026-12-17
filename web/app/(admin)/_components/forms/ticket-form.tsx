"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/app/_components/ui/button";
import { Input } from "@/app/_components/ui/input";
import { FormField, NativeSelect, Textarea } from "@/app/_components/shared/form";
import { adminCreateTicketAction } from "../../_actions/tickets";
import { useAction } from "@/hooks/use-action";
import { TICKET_PRIORITY_LABEL, TICKET_TYPE_LABEL } from "@/lib/labels";
import { FormDialog } from "@/app/_components/shared/form-dialog";
import type { CompanyOption } from "./types";

export function AdminTicketDialog({
  open,
  onOpenChange,
  companies,
  fixedCompanyId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companies: CompanyOption[];
  fixedCompanyId?: string;
}) {
  const router = useRouter();
  const { run, pending } = useAction();
  const [companyId, setCompanyId] = useState(fixedCompanyId ?? "");
  const projects = companies.find((company) => company.id === companyId)?.projects ?? [];

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title="Abrir chamado" description="O cliente será avisado no WhatsApp com o número de protocolo.">
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const formData = new FormData(event.currentTarget);
          if (fixedCompanyId) formData.set("companyId", fixedCompanyId);
          run(() => adminCreateTicketAction(formData), {
            onSuccess: (data) => { onOpenChange(false); router.push(`/chamados/${data.id}`); },
          });
        }}
      >
        <FormField label="Cliente *">
          <NativeSelect name="companyId" required value={companyId} disabled={Boolean(fixedCompanyId)} onChange={(event) => setCompanyId(event.target.value)}>
            <option value="">Selecione…</option>
            {companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
          </NativeSelect>
        </FormField>
        <FormField label="Projeto">
          <NativeSelect name="projectId">
            <option value="">Geral</option>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
          </NativeSelect>
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Tipo">
            <NativeSelect name="type" defaultValue="CHANGE">
              {Object.entries(TICKET_TYPE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </NativeSelect>
          </FormField>
          <FormField label="Prioridade">
            <NativeSelect name="priority" defaultValue="NORMAL">
              {Object.entries(TICKET_PRIORITY_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </NativeSelect>
          </FormField>
        </div>
        <FormField label="Título *"><Input name="title" required minLength={4} maxLength={140} /></FormField>
        <FormField label="Descrição *"><Textarea name="description" required minLength={10} maxLength={5000} /></FormField>
        <FormField label="Anexos" hint="Até 5 arquivos de 10MB."><Input name="files" type="file" multiple /></FormField>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button type="submit" disabled={pending}>{pending ? "Abrindo..." : "Abrir chamado"}</Button>
        </div>
      </form>
    </FormDialog>
  );
}
