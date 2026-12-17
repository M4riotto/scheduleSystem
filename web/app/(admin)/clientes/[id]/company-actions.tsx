"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/app/_components/ui/button";
import { CompanyFormDialog, type CompanyFormValues } from "../../_components/forms/company-form";
import { ContactFormDialog } from "../../_components/forms/contact-form";
import { useAction } from "@/hooks/use-action";
import { deleteCompanyAction } from "../../_actions/companies";
import { confirmAction } from "../../_components/rows/icon-action";

export function CompanyHeaderActions({ company }: { company: CompanyFormValues & { id: string } }) {
  const [editing, setEditing] = useState(false);
  const router = useRouter();
  const { run, pending } = useAction();

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setEditing(true)}><Pencil className="size-4" /> Editar</Button>
      <Button variant="destructive" size="sm" disabled={pending}
        onClick={() => confirmAction(`Excluir ${company.name}? Esta ação não pode ser desfeita.`) &&
          run(() => deleteCompanyAction(company.id), { refresh: false, onSuccess: () => router.replace("/clientes") })}>
        <Trash2 className="size-4" /> Excluir
      </Button>
      <CompanyFormDialog open={editing} onOpenChange={setEditing} initial={company} />
    </>
  );
}

export function NewContactButton({ companyId }: { companyId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}><Plus className="size-4" /> Contato</Button>
      <ContactFormDialog open={open} onOpenChange={setOpen} companyId={companyId} />
    </>
  );
}
