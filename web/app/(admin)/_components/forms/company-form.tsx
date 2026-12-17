"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/app/_components/ui/button";
import { Input } from "@/app/_components/ui/input";
import { FormField, NativeSelect, Textarea } from "@/app/_components/shared/form";
import { companySchema, type CompanyInput } from "@/lib/validation/schemas";
import { createCompanyAction, updateCompanyAction } from "../../_actions/companies";
import { useAction } from "@/hooks/use-action";
import { COMPANY_STATUS_LABEL } from "@/lib/labels";
import { maskPhone } from "@/lib/utils/masks";
import { FormDialog } from "@/app/_components/shared/form-dialog";

export type CompanyFormValues = CompanyInput & { id?: string };

export function CompanyFormDialog({
  open,
  onOpenChange,
  initial,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: CompanyFormValues;
  onSaved?: (id: string) => void;
}) {
  const { run, pending } = useAction();
  const form = useForm<CompanyInput>({
    resolver: zodResolver(companySchema),
    values: initial ?? { name: "", status: "ACTIVE" },
  });
  const errors = form.formState.errors;

  function submit(data: CompanyInput) {
    run(() => (initial?.id ? updateCompanyAction(initial.id, data) : createCompanyAction(data)), {
      onSuccess: (result) => {
        onOpenChange(false);
        form.reset();
        if (result && typeof result === "object" && "id" in result) onSaved?.(result.id as string);
      },
    });
  }

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={initial?.id ? "Editar cliente" : "Novo cliente"} wide
      description="Cadastre a empresa uma única vez e vincule quantos projetos e contatos precisar.">
      <form onSubmit={form.handleSubmit(submit)} className="grid gap-4 sm:grid-cols-2" noValidate>
        <FormField label="Nome / Razão social *" error={errors.name?.message} className="sm:col-span-2">
          <Input {...form.register("name")} />
        </FormField>
        <FormField label="Nome fantasia" error={errors.tradeName?.message}>
          <Input {...form.register("tradeName")} />
        </FormField>
        <FormField label="CPF / CNPJ" error={errors.document?.message}>
          <Input inputMode="numeric" {...form.register("document")} />
        </FormField>
        <FormField label="E-mail" error={errors.email?.message}>
          <Input type="email" {...form.register("email")} />
        </FormField>
        <FormField label="Telefone" error={errors.phone?.message}>
          <Input
            inputMode="tel"
            {...form.register("phone", { onChange: (event) => (event.target.value = maskPhone(event.target.value)) })}
          />
        </FormField>
        <FormField label="Endereço" error={errors.address?.message} className="sm:col-span-2">
          <Input {...form.register("address")} />
        </FormField>
        <FormField label="Status" error={errors.status?.message}>
          <NativeSelect {...form.register("status")}>
            {Object.entries(COMPANY_STATUS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField label="Observações" error={errors.notes?.message} className="sm:col-span-2">
          <Textarea {...form.register("notes")} />
        </FormField>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Salvar"}</Button>
        </div>
      </form>
    </FormDialog>
  );
}
