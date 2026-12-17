"use client";

import { useForm, useWatch, type Control } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/app/_components/ui/button";
import { Input } from "@/app/_components/ui/input";
import { CheckboxField, FormField, NativeSelect, Textarea } from "@/app/_components/shared/form";
import { projectSchema, type ProjectInput } from "@/lib/validation/schemas";
import { createProjectAction, updateProjectAction } from "../../_actions/projects";
import { useAction } from "@/hooks/use-action";
import { BILLING_CYCLE_LABEL, PROJECT_STATUS_LABEL } from "@/lib/labels";
import { addMonthsKeepingDay, calendarDayInSaoPaulo, formatDateDisplay, toUtcNoon } from "@/lib/utils/date";
import { FormDialog } from "@/app/_components/shared/form-dialog";
import type { CompanyOption } from "./types";

const CYCLE_MONTHS: Record<string, number> = { MONTHLY: 1, QUARTERLY: 3, SEMIANNUAL: 6, YEARLY: 12, ONE_TIME: 0 };

/** Mostra as próximas datas de vencimento: a 1ª é o "próximo vencimento", as seguintes usam o "dia de vencimento" */
function DueDatesPreview({ control }: { control: Control<ProjectInput> }) {
  const [firstDueDate, billingCycle, dueDayRaw] = useWatch({ control, name: ["firstDueDate", "billingCycle", "dueDay"] });
  const dueDay = Number(dueDayRaw);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(firstDueDate || "")) || !(dueDay >= 1 && dueDay <= 31)) return null;

  const months = CYCLE_MONTHS[billingCycle] ?? 1;
  const dates = [toUtcNoon(String(firstDueDate))];
  for (let index = 0; months > 0 && index < 3; index++) dates.push(addMonthsKeepingDay(dates[dates.length - 1], months, dueDay));
  const differentDay = months > 0 && dates[0].getUTCDate() !== dueDay;

  return (
    <div className="rounded-xl border border-primary/25 bg-primary/5 px-3 py-2.5 text-xs sm:col-span-2">
      <p>
        <span className="font-semibold">Próximas faturas:</span> {dates.map((date) => formatDateDisplay(date)).join(" · ")}
        {months > 0 && " …"}
      </p>
      {differentDay && (
        <p className="mt-1 text-muted-foreground">
          A 1ª vence em {formatDateDisplay(dates[0])}; as seguintes, todo dia {dueDay}.
        </p>
      )}
      <p className="mt-1 text-muted-foreground">Cada fatura é gerada e enviada ao cliente alguns dias antes do vencimento (rotina da manhã).</p>
    </div>
  );
}

export type ProjectFormValues = ProjectInput & { id?: string };

export function ProjectFormDialog({
  open,
  onOpenChange,
  companies,
  initial,
  fixedCompanyId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companies: CompanyOption[];
  initial?: ProjectFormValues;
  fixedCompanyId?: string;
}) {
  const { run, pending } = useAction();
  const today = calendarDayInSaoPaulo();
  const form = useForm<ProjectInput>({
    resolver: zodResolver(projectSchema),
    values: initial ?? {
      companyId: fixedCompanyId ?? "",
      name: "",
      amount: "",
      billingCycle: "MONTHLY",
      dueDay: 10,
      startDate: today,
      firstDueDate: today,
      status: "ACTIVE",
      monitorEnabled: true,
      monitorNotifyClient: false,
      generateNow: true,
    },
  });
  const errors = form.formState.errors;

  function submit(data: ProjectInput) {
    run(() => (initial?.id ? updateProjectAction(initial.id, data) : createProjectAction(data)), {
      onSuccess: () => onOpenChange(false),
    });
  }

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} wide title={initial?.id ? "Editar projeto" : "Novo projeto"}
      description="O valor combinado gera as faturas automaticamente conforme a periodicidade.">
      <form onSubmit={form.handleSubmit(submit)} className="grid gap-4 sm:grid-cols-2" noValidate>
        <FormField label="Cliente *" error={errors.companyId?.message} className="sm:col-span-2">
          <NativeSelect {...form.register("companyId")} disabled={Boolean(fixedCompanyId)}>
            <option value="">Selecione…</option>
            {companies.map((company) => (
              <option key={company.id} value={company.id}>{company.name}</option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField label="Nome do projeto *" error={errors.name?.message}><Input {...form.register("name")} /></FormField>
        <FormField label="Link" error={errors.url?.message} hint="Usado na Área do Cliente e no monitoramento.">
          <Input placeholder="https://" {...form.register("url")} />
        </FormField>
        <FormField label="Valor combinado (R$) *" error={errors.amount?.message}>
          <Input inputMode="decimal" placeholder="0,00" {...form.register("amount")} />
        </FormField>
        <FormField label="Periodicidade *" error={errors.billingCycle?.message}>
          <NativeSelect {...form.register("billingCycle")}>
            {Object.entries(BILLING_CYCLE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </NativeSelect>
        </FormField>
        <FormField label="Dia de vencimento *" error={errors.dueDay?.message}>
          <Input type="number" min={1} max={31} {...form.register("dueDay")} />
        </FormField>
        <FormField label="Próximo vencimento *" error={errors.firstDueDate?.message} hint="Vencimento da próxima fatura. Depois dela, vale o dia de vencimento.">
          <Input type="date" {...form.register("firstDueDate")} />
        </FormField>
        <DueDatesPreview control={form.control} />
        <FormField label="Início do contrato *" error={errors.startDate?.message}><Input type="date" {...form.register("startDate")} /></FormField>
        <FormField label="Fim do contrato" error={errors.endDate?.message} hint="Opcional. Gera alerta de renovação.">
          <Input type="date" {...form.register("endDate")} />
        </FormField>
        <FormField label="Status" error={errors.status?.message}>
          <NativeSelect {...form.register("status")}>
            {Object.entries(PROJECT_STATUS_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </NativeSelect>
        </FormField>
        <FormField label="Prazo de atendimento (horas)" error={errors.slaHours?.message} hint="Opcional. Vazio = padrão por prioridade.">
          <Input type="number" min={1} max={720} {...form.register("slaHours")} />
        </FormField>
        <FormField label="Descrição / escopo" error={errors.description?.message} className="sm:col-span-2">
          <Textarea {...form.register("description")} />
        </FormField>
        <CheckboxField label="Monitorar o link" description="Verifica periodicamente se o site está no ar e avisa no WhatsApp." {...form.register("monitorEnabled")} />
        <CheckboxField label="Avisar o cliente quando cair" {...form.register("monitorNotifyClient")} />
        {!initial?.id && (
          <div className="sm:col-span-2">
            <CheckboxField label="Gerar a primeira fatura agora e enviar ao cliente"
              description="Cria a fatura do próximo vencimento com o link da InfinitePay e envia por WhatsApp e e-mail, sem esperar a rotina da manhã."
              {...form.register("generateNow")} />
          </div>
        )}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Salvar"}</Button>
        </div>
      </form>
    </FormDialog>
  );
}
