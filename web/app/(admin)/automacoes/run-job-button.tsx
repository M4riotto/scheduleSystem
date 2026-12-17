"use client";

import { Play } from "lucide-react";
import { Button } from "@/app/_components/ui/button";
import { useAction } from "@/hooks/use-action";
import { runJobNowAction } from "../_actions/system";
import { confirmAction } from "../_components/rows/icon-action";

export function RunJobButton({ job }: { job: "daily" | "monitor" | "sla" }) {
  const { run, pending } = useAction();
  return (
    <Button size="sm" variant="outline" disabled={pending}
      onClick={() => (job !== "daily" || confirmAction("Rodar a rotina da manhã agora? Ela envia cobranças no WhatsApp.")) && run(() => runJobNowAction(job))}>
      <Play className="size-4" /> {pending ? "Executando..." : "Rodar agora"}
    </Button>
  );
}
