"use client";

import { useState } from "react";
import { Button } from "@/app/_components/ui/button";
import { Input } from "@/app/_components/ui/input";
import { CheckboxField, FormField, NativeSelect, Textarea } from "@/app/_components/shared/form";
import { uploadDocumentAction } from "../../_actions/documents";
import { useAction } from "@/hooks/use-action";
import { DOCUMENT_TYPE_LABEL } from "@/lib/labels";
import { FormDialog } from "@/app/_components/shared/form-dialog";
import type { CompanyOption } from "./types";

export function DocumentUploadDialog({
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
  const { run, pending } = useAction();
  const [companyId, setCompanyId] = useState(fixedCompanyId ?? "");
  const projects = companies.find((company) => company.id === companyId)?.projects ?? [];

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title="Enviar contrato / documento"
      description="Contratos e aditivos (PDF) ficam aguardando a assinatura eletrônica do cliente.">
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const formData = new FormData(event.currentTarget);
          if (fixedCompanyId) formData.set("companyId", fixedCompanyId);
          run(() => uploadDocumentAction(formData), { onSuccess: () => onOpenChange(false) });
        }}
      >
        <FormField label="Cliente *">
          <NativeSelect name="companyId" required value={companyId} disabled={Boolean(fixedCompanyId)}
            onChange={(event) => setCompanyId(event.target.value)}>
            <option value="">Selecione…</option>
            {companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
          </NativeSelect>
        </FormField>
        <FormField label="Projeto">
          <NativeSelect name="projectId">
            <option value="">Sem projeto</option>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
          </NativeSelect>
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Tipo *">
            <NativeSelect name="type" defaultValue="CONTRACT">
              {Object.entries(DOCUMENT_TYPE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </NativeSelect>
          </FormField>
          <FormField label="Título *"><Input name="title" required maxLength={160} /></FormField>
        </div>
        <FormField label="Descrição"><Textarea name="description" maxLength={1000} /></FormField>
        <FormField label="Arquivo *" hint="PDF para contratos. Máx. 10MB.">
          <Input name="file" type="file" required accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx,.zip,.txt" />
        </FormField>
        <CheckboxField name="notify" defaultChecked label="Avisar o cliente no WhatsApp" description="Envia o pedido de assinatura para o responsável financeiro." />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button type="submit" disabled={pending}>{pending ? "Enviando..." : "Enviar"}</Button>
        </div>
      </form>
    </FormDialog>
  );
}
