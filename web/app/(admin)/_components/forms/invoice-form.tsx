"use client";

import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/app/_components/ui/button";
import { Input } from "@/app/_components/ui/input";
import { CheckboxField, FormField, NativeSelect, Textarea } from "@/app/_components/shared/form";
import { invoiceSchema, type InvoiceInput } from "@/lib/validation/schemas";
import { createInvoiceAction } from "../../_actions/invoices";
import { useAction } from "@/hooks/use-action";
import { calendarDayInSaoPaulo } from "@/lib/utils/date";
import { FormDialog } from "@/app/_components/shared/form-dialog";
import type { CompanyOption } from "./types";

export function InvoiceFormDialog({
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
  const form = useForm<InvoiceInput>({
    resolver: zodResolver(invoiceSchema),
    defaultValues: { companyId: fixedCompanyId ?? "", description: "", amount: "", dueDate: calendarDayInSaoPaulo(), sendNow: true },
  });
  const companyId = useWatch({ control: form.control, name: "companyId" });
  const projects = companies.find((company) => company.id === companyId)?.projects ?? [];
  const errors = form.formState.errors;

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title="Nova fatura avulsa"
      description="Para cobranças fora da recorrência (ex.: alteração extra, setup).">
      <form
        noValidate
        className="grid gap-4"
        onSubmit={form.handleSubmit((data) =>
          run(() => createInvoiceAction(data), { onSuccess: () => { onOpenChange(false); form.reset(); } }),
        )}
      >
        <FormField label="Cliente *" error={errors.companyId?.message}>
          <NativeSelect {...form.register("companyId")} disabled={Boolean(fixedCompanyId)}>
            <option value="">Selecione…</option>
            {companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
          </NativeSelect>
        </FormField>
        <FormField label="Projeto" error={errors.projectId?.message}>
          <NativeSelect {...form.register("projectId")}>
            <option value="">Sem projeto</option>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
          </NativeSelect>
        </FormField>
        <FormField label="Descrição *" error={errors.description?.message}><Input {...form.register("description")} /></FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Valor (R$) *" error={errors.amount?.message}><Input inputMode="decimal" placeholder="0,00" {...form.register("amount")} /></FormField>
          <FormField label="Vencimento *" error={errors.dueDate?.message}><Input type="date" {...form.register("dueDate")} /></FormField>
        </div>
        <FormField label="Observações internas" error={errors.notes?.message}><Textarea {...form.register("notes")} /></FormField>
        <CheckboxField label="Enviar cobrança agora" defaultChecked
          onChange={(event) => form.setValue("sendNow", event.target.checked)}
          description="Gera o link da InfinitePay e envia ao cliente por WhatsApp e e-mail. A baixa é automática pelo webhook." />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button type="submit" disabled={pending}>{pending ? "Criando..." : "Criar fatura"}</Button>
        </div>
      </form>
    </FormDialog>
  );
}
