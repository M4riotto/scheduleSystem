"use client";

import { useState } from "react";
import { KeyRound, Pencil, Trash2, UserX } from "lucide-react";
import { IconAction, confirmAction } from "./icon-action";
import { ContactFormDialog } from "../forms/contact-form";
import { useAction } from "@/hooks/use-action";
import { deleteContactAction, grantPortalAccessAction, revokePortalAccessAction } from "../../_actions/companies";
import { toast } from "@/app/_components/ui/toast";
import type { ContactInput } from "@/lib/validation/schemas";

export function ContactActions({ contact, hasAccess }: { contact: ContactInput & { id: string }; hasAccess: boolean }) {
  const [editing, setEditing] = useState(false);
  const { run, busyKey } = useAction();

  return (
    <div className="flex items-center justify-end gap-0.5">
      <IconAction
        icon={KeyRound}
        title={hasAccess ? "Reenviar acesso (nova senha)" : "Liberar acesso ao portal"}
        busy={busyKey === "grant"}
        onClick={() => {
          if (hasAccess && !confirmAction("Gerar uma nova senha e enviar para o contato?")) return;
          run(() => grantPortalAccessAction(contact.id), {
            key: "grant",
            onSuccess: (data) => {
              if (data.temporaryPassword) {
                toast.warning("WhatsApp e e-mail indisponíveis", {
                  description: `Repasse a senha temporária manualmente: ${data.temporaryPassword}`,
                  timeout: 60_000,
                });
              }
            },
          });
        }}
      />
      {hasAccess && (
        <IconAction icon={UserX} title="Revogar acesso" busy={busyKey === "revoke"}
          onClick={() => confirmAction("Revogar o acesso deste contato?") && run(() => revokePortalAccessAction(contact.id), { key: "revoke" })} />
      )}
      <IconAction icon={Pencil} title="Editar" onClick={() => setEditing(true)} />
      <IconAction icon={Trash2} title="Excluir" danger busy={busyKey === "delete"}
        onClick={() => confirmAction("Excluir este contato?") && run(() => deleteContactAction(contact.id), { key: "delete" })} />
      <ContactFormDialog open={editing} onOpenChange={setEditing} companyId={contact.companyId} initial={contact} />
    </div>
  );
}
