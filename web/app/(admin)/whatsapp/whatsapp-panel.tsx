"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, RotateCcw, Send } from "lucide-react";
import { Button } from "@/app/_components/ui/button";
import { Input } from "@/app/_components/ui/input";
import { Badge } from "@/app/_components/ui/badge";
import { Section } from "@/app/_components/shared/ui-bits";
import { useAction } from "@/hooks/use-action";
import { getWhatsappStatusAction, resetWhatsappAction, sendWhatsappTestAction } from "../_actions/system";
import { confirmAction } from "../_components/rows/icon-action";

type Status = { online: boolean; ready: boolean; qrDataUrl: string | null; phone: string | null; error?: string };

export function WhatsappPanel() {
  const [status, setStatus] = useState<Status | null>(null);
  const [testPhone, setTestPhone] = useState("");
  const { run, busyKey } = useAction();

  const load = useCallback(async () => {
    const result = await getWhatsappStatusAction();
    if (result.success) setStatus(result.data);
  }, []);

  useEffect(() => {
    // Atualiza a cada 5s enquanto o QR não for lido; depois a cada 30s
    const timer = setTimeout(() => void load(), 0);
    const interval = setInterval(() => void load(), status?.ready ? 30_000 : 5_000);
    return () => { clearTimeout(timer); clearInterval(interval); };
  }, [load, status?.ready]);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Section title="Conexão" action={<Button size="sm" variant="ghost" onClick={() => void load()}><RefreshCw className="size-4" /></Button>}>
        {!status ? (
          <p className="text-sm text-muted-foreground">Consultando o bot…</p>
        ) : !status.online ? (
          <div className="space-y-2 text-sm">
            <Badge variant="destructive">Bot fora do ar</Badge>
            <p className="text-muted-foreground">Não foi possível falar com o bot. Confira WHATSAPP_BOT_URL, o token e se o app está rodando na Discloud.</p>
          </div>
        ) : status.ready ? (
          <div className="space-y-2 text-sm">
            <Badge variant="success">Conectado</Badge>
            <p>Número: <strong>{status.phone ?? "-"}</strong></p>
          </div>
        ) : status.qrDataUrl ? (
          <div className="space-y-3 text-sm">
            <Badge variant="warning">Aguardando leitura do QR Code</Badge>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={status.qrDataUrl} alt="QR Code do WhatsApp" className="size-64 rounded-xl bg-white p-2" />
            <p className="text-xs text-muted-foreground">WhatsApp → Aparelhos conectados → Conectar aparelho.</p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Gerando QR Code…</p>
        )}
        <div className="mt-4">
          <Button variant="outline" size="sm" disabled={busyKey === "reset"}
            onClick={() => confirmAction("Desconectar o número atual e gerar um novo QR Code?") &&
              run(() => resetWhatsappAction(), { key: "reset", refresh: false, onSuccess: () => setStatus(null) })}>
            <RotateCcw className="size-4" /> Reconectar / trocar número
          </Button>
        </div>
      </Section>

      <Section title="Enviar teste">
        <form className="flex gap-2" onSubmit={(event) => {
          event.preventDefault();
          run(() => sendWhatsappTestAction(testPhone), { key: "test", refresh: false });
        }}>
          <Input value={testPhone} onChange={(event) => setTestPhone(event.target.value)} placeholder="(11) 99999-9999" inputMode="tel" />
          <Button type="submit" disabled={busyKey === "test" || !status?.ready}><Send className="size-4" /> Enviar</Button>
        </form>
        <p className="mt-3 text-xs text-muted-foreground">Os alertas do administrador vão para o número em ADMIN_WHATSAPP no .env.</p>
      </Section>
    </div>
  );
}
