"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/app/_components/ui/button";
import { CompanyFormDialog } from "./forms/company-form";
import { ProjectFormDialog } from "./forms/project-form";
import { InvoiceFormDialog } from "./forms/invoice-form";
import { DocumentUploadDialog } from "./forms/document-form";
import { AdminTicketDialog } from "./forms/ticket-form";
import type { CompanyOption } from "./forms/types";
import { useRouter } from "next/navigation";

type Kind = "company" | "project" | "invoice" | "document" | "ticket";

const LABEL: Record<Kind, string> = {
  company: "Novo cliente",
  project: "Novo projeto",
  invoice: "Nova fatura",
  document: "Enviar documento",
  ticket: "Abrir chamado",
};

/** Botão "Novo …" que abre o formulário correspondente */
export function NewButton({
  kind,
  companies = [],
  fixedCompanyId,
  variant = "default",
}: {
  kind: Kind;
  companies?: CompanyOption[];
  fixedCompanyId?: string;
  variant?: "default" | "outline";
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const common = { open, onOpenChange: setOpen, companies, fixedCompanyId };

  return (
    <>
      <Button variant={variant} size="sm" onClick={() => setOpen(true)}>
        <Plus className="size-4" /> {LABEL[kind]}
      </Button>
      {kind === "company" && (
        <CompanyFormDialog open={open} onOpenChange={setOpen} onSaved={(id) => router.push(`/clientes/${id}`)} />
      )}
      {kind === "project" && <ProjectFormDialog {...common} />}
      {kind === "invoice" && <InvoiceFormDialog {...common} />}
      {kind === "document" && <DocumentUploadDialog {...common} />}
      {kind === "ticket" && <AdminTicketDialog {...common} />}
    </>
  );
}
