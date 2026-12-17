"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/app/_components/ui/button";
import { Input } from "@/app/_components/ui/input";
import { FormField, NativeSelect, Textarea } from "@/app/_components/shared/form";
import { useAction } from "@/hooks/use-action";
import { TICKET_PRIORITY_LABEL, TICKET_TYPE_LABEL } from "@/lib/labels";
import { clientCreateTicketAction } from "../../_actions";

export function NewTicketForm({ projects, defaultProjectId }: { projects: { id: string; name: string }[]; defaultProjectId: string }) {
  const router = useRouter();
  const { run, pending } = useAction();

  return (
    <form
      className="grid max-w-2xl gap-4 rounded-2xl border border-border bg-card p-5"
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        run(() => clientCreateTicketAction(formData), {
          refresh: false,
          onSuccess: (data) => router.push(`/portal/chamados/${data.id}`),
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Projeto">
          <NativeSelect name="projectId" defaultValue={defaultProjectId}>
            <option value="">Geral</option>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
          </NativeSelect>
        </FormField>
        <FormField label="Tipo de solicitação">
          <NativeSelect name="type" defaultValue="CHANGE">
            {Object.entries(TICKET_TYPE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </NativeSelect>
        </FormField>
        <FormField label="Prioridade" hint="Urgente: site fora do ar ou algo que impede vendas.">
          <NativeSelect name="priority" defaultValue="NORMAL">
            {Object.entries(TICKET_PRIORITY_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </NativeSelect>
        </FormField>
      </div>
      <FormField label="Título *"><Input name="title" required minLength={4} maxLength={140} placeholder="Ex.: Trocar o banner da página inicial" /></FormField>
      <FormField label="Descrição *"><Textarea name="description" required minLength={10} maxLength={5000} className="min-h-40" /></FormField>
      <FormField label="Anexos" hint="Até 5 arquivos (PDF, imagens, DOCX, XLSX, ZIP) de no máximo 10MB."><Input name="files" type="file" multiple /></FormField>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => router.back()}>Cancelar</Button>
        <Button type="submit" disabled={pending}>{pending ? "Enviando..." : "Abrir chamado"}</Button>
      </div>
    </form>
  );
}
