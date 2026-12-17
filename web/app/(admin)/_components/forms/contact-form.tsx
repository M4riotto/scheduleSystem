"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/app/_components/ui/button";
import { Input } from "@/app/_components/ui/input";
import { CheckboxField, FormField } from "@/app/_components/shared/form";
import { contactSchema, type ContactInput } from "@/lib/validation/schemas";
import { saveContactAction } from "../../_actions/companies";
import { useAction } from "@/hooks/use-action";
import { maskPhone } from "@/lib/utils/masks";
import { FormDialog } from "@/app/_components/shared/form-dialog";

export function ContactFormDialog({
  open,
  onOpenChange,
  companyId,
  initial,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  initial?: ContactInput & { id: string };
}) {
  const { run, pending } = useAction();
  const form = useForm<ContactInput>({
    resolver: zodResolver(contactSchema),
    values: initial ?? { companyId, name: "", email: "", isPrimary: false, receivesWhatsapp: true },
  });
  const errors = form.formState.errors;

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={initial ? "Editar contato" : "Novo contato"}
      description="Contatos podem receber acesso à Área do Cliente e avisos no WhatsApp.">
      <form
        noValidate
        className="grid gap-4"
        onSubmit={form.handleSubmit((data) =>
          run(() => saveContactAction(initial?.id ?? null, data), { onSuccess: () => onOpenChange(false) }),
        )}
      >
        <FormField label="Nome *" error={errors.name?.message}><Input {...form.register("name")} /></FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="E-mail (login) *" error={errors.email?.message}><Input type="email" {...form.register("email")} /></FormField>
          <FormField label="WhatsApp" error={errors.phone?.message}>
            <Input inputMode="tel" {...form.register("phone", { onChange: (event) => (event.target.value = maskPhone(event.target.value)) })} />
          </FormField>
          <FormField label="CPF" error={errors.cpf?.message}><Input inputMode="numeric" {...form.register("cpf")} /></FormField>
          <FormField label="Cargo" error={errors.role?.message}><Input {...form.register("role")} /></FormField>
        </div>
        <CheckboxField label="Responsável financeiro" description="Recebe cobranças, links de pagamento e contratos." {...form.register("isPrimary")} />
        <CheckboxField label="Recebe avisos no WhatsApp" {...form.register("receivesWhatsapp")} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Salvar"}</Button>
        </div>
      </form>
    </FormDialog>
  );
}
