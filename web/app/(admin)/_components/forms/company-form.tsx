"use client";

import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/app/_components/ui/button";
import { Input } from "@/app/_components/ui/input";
import { CheckboxField, FormField, NativeSelect, Textarea } from "@/app/_components/shared/form";
import { companySchema, createCompanySchema, type CompanyInput, type CreateCompanyInput } from "@/lib/validation/schemas";
import { toast } from "@/app/_components/ui/toast";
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
  const isNew = !initial?.id;
  const form = useForm<CreateCompanyInput>({
    // Na edição o responsável é gerenciado na lista de contatos
    resolver: zodResolver(isNew ? createCompanySchema : companySchema),
    values: initial ?? { name: "", status: "ACTIVE", sendAccess: true },
  });
  const errors = form.formState.errors;
  const sendAccess = useWatch({ control: form.control, name: "sendAccess" });

  function submit(data: CreateCompanyInput) {
    if (!isNew) {
      run(() => updateCompanyAction(initial!.id, data), { onSuccess: () => onOpenChange(false) });
      return;
    }
    run(() => createCompanyAction(data), {
      onSuccess: (result) => {
        onOpenChange(false);
        form.reset();
        if (result.access?.temporaryPassword) {
          toast.warning("E-mail e WhatsApp indisponíveis", {
            description: `Repasse a senha temporária manualmente: ${result.access.temporaryPassword}`,
            timeout: 60_000,
          });
        }
        onSaved?.(result.id);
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

        {isNew && (
          <fieldset className="grid gap-4 rounded-2xl border border-primary/25 bg-primary/5 p-4 sm:col-span-2 sm:grid-cols-2">
            <legend className="px-1 text-sm font-semibold">Responsável · acesso à Área do Cliente</legend>
            <p className="-mt-1 text-xs text-muted-foreground sm:col-span-2">
              Campos vazios usam os dados da empresa. Esta pessoa recebe as cobranças e os avisos de chamados.
            </p>
            <FormField label="Nome do responsável" error={errors.contactName?.message}>
              <Input placeholder="Igual ao nome do cliente" {...form.register("contactName")} />
            </FormField>
            <FormField label="WhatsApp" error={errors.contactPhone?.message}>
              <Input inputMode="tel" placeholder="Igual ao telefone da empresa"
                {...form.register("contactPhone", { onChange: (event) => (event.target.value = maskPhone(event.target.value)) })} />
            </FormField>
            <FormField label="E-mail de login" error={errors.contactEmail?.message} className="sm:col-span-2">
              <Input type="email" placeholder="Igual ao e-mail da empresa" {...form.register("contactEmail")} />
            </FormField>
            <div className="sm:col-span-2">
              <CheckboxField label="Enviar acesso agora" checked={sendAccess ?? true}
                onChange={(event) => form.setValue("sendAccess", event.target.checked)}
                description="Cria o login e envia e-mail + WhatsApp com a senha temporária e o link do portal." />
            </div>
          </fieldset>
        )}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button type="submit" disabled={pending}>{pending ? "Salvando..." : isNew && sendAccess !== false ? "Salvar e enviar acesso" : "Salvar"}</Button>
        </div>
      </form>
    </FormDialog>
  );
}
