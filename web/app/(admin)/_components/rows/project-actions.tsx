"use client";

import { useState } from "react";
import { Activity, Pencil, Trash2 } from "lucide-react";
import { IconAction, confirmAction } from "./icon-action";
import { ProjectFormDialog, type ProjectFormValues } from "../forms/project-form";
import type { CompanyOption } from "../forms/types";
import { useAction } from "@/hooks/use-action";
import { checkProjectNowAction, deleteProjectAction } from "../../_actions/projects";
import { toast } from "@/app/_components/ui/toast";

export function ProjectActions({ project, companies }: { project: ProjectFormValues & { id: string }; companies: CompanyOption[] }) {
  const [editing, setEditing] = useState(false);
  const { run, busyKey } = useAction();

  return (
    <div className="flex items-center justify-end gap-0.5">
      {project.url && (
        <IconAction icon={Activity} title="Verificar agora" busy={busyKey === "check"}
          onClick={() => run(() => checkProjectNowAction(project.id), {
            key: "check",
            onSuccess: (result) => (result.isUp ? toast.success(`No ar (${result.httpStatus}, ${result.responseMs}ms)`) : toast.error(`Fora do ar: ${result.error}`)),
          })} />
      )}
      <IconAction icon={Pencil} title="Editar" onClick={() => setEditing(true)} />
      <IconAction icon={Trash2} title="Excluir" danger busy={busyKey === "delete"}
        onClick={() => confirmAction("Excluir este projeto? Faturas pendentes dele também serão desvinculadas.") && run(() => deleteProjectAction(project.id), { key: "delete" })} />
      <ProjectFormDialog open={editing} onOpenChange={setEditing} companies={companies} initial={project} fixedCompanyId={project.companyId} />
    </div>
  );
}
