"use client";

import { Ban, Download, FileCheck2, PenLine, Send, Trash2 } from "lucide-react";
import { IconAction, confirmAction } from "./icon-action";
import { useAction } from "@/hooks/use-action";
import { cancelDocumentAction, deleteDocumentAction, resendSignatureRequestAction } from "../../_actions/documents";

export function DocumentActions({ documentId, status, hasSigned }: { documentId: string; status: string; hasSigned: boolean }) {
  const { run, busyKey } = useAction();
  const base = `/api/files/document/${documentId}`;
  return (
    <div className="flex items-center justify-end gap-0.5">
      <IconAction icon={Download} title="Baixar original" href={`${base}?kind=original`} />
      {hasSigned && <IconAction icon={FileCheck2} title="Baixar PDF assinado" href={`${base}?kind=signed`} />}
      {hasSigned && <IconAction icon={PenLine} title="Ver rubrica" href={`${base}?kind=signature`} />}
      {status === "PENDING_SIGNATURE" && (
        <>
          <IconAction icon={Send} title="Reenviar pedido de assinatura" busy={busyKey === "send"}
            onClick={() => run(() => resendSignatureRequestAction(documentId), { key: "send" })} />
          <IconAction icon={Ban} title="Cancelar" busy={busyKey === "cancel"}
            onClick={() => confirmAction("Cancelar este documento?") && run(() => cancelDocumentAction(documentId), { key: "cancel" })} />
        </>
      )}
      {status !== "SIGNED" && (
        <IconAction icon={Trash2} title="Excluir" danger busy={busyKey === "delete"}
          onClick={() => confirmAction("Excluir este documento definitivamente?") && run(() => deleteDocumentAction(documentId), { key: "delete" })} />
      )}
    </div>
  );
}
