"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import SignatureCanvas from "react-signature-canvas";
import { ExternalLink, PenLine, RotateCcw, ShieldCheck } from "lucide-react";
import { Button } from "@/app/_components/ui/button";
import { Input } from "@/app/_components/ui/input";
import { FormField } from "@/app/_components/shared/form";
import { FormDialog } from "@/app/_components/shared/form-dialog";
import { useAction } from "@/hooks/use-action";
import { toast } from "@/app/_components/ui/toast";
import { requestSignatureCodeAction, signDocumentAction } from "../_actions";

export function SignDocumentButton({ documentId, title, signerName, requireOtp }: { documentId: string; title: string; signerName: string; requireOtp: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}><PenLine className="size-4" /> Assinar</Button>
      {open && <SignDialog open={open} onOpenChange={setOpen} documentId={documentId} title={title} signerName={signerName} requireOtp={requireOtp} />}
    </>
  );
}

function SignDialog({ open, onOpenChange, documentId, title, signerName, requireOtp }: {
  open: boolean; onOpenChange: (open: boolean) => void; documentId: string; title: string; signerName: string; requireOtp: boolean;
}) {
  const padRef = useRef<SignatureCanvas | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [hasSignature, setHasSignature] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [opened, setOpened] = useState(false);
  const [signerDocument, setSignerDocument] = useState("");
  const [code, setCode] = useState("");
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const { run, busyKey } = useAction();

  // Ajusta o canvas à tela (inclusive telas retina) para o traço não ficar deslocado
  const resizeCanvas = useCallback(() => {
    const pad = padRef.current;
    const box = boxRef.current;
    if (!pad || !box) return;
    const canvas = pad.getCanvas();
    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    const { width, height } = box.getBoundingClientRect();
    if (!width || !height) return;
    canvas.width = Math.floor(width * ratio);
    canvas.height = Math.floor(height * ratio);
    canvas.getContext("2d")?.scale(ratio, ratio);
    pad.clear();
    setHasSignature(false);
  }, []);

  useEffect(() => {
    const timer = setTimeout(resizeCanvas, 150);
    window.addEventListener("resize", resizeCanvas);
    return () => { clearTimeout(timer); window.removeEventListener("resize", resizeCanvas); };
  }, [resizeCanvas]);

  function submit() {
    const pad = padRef.current;
    if (!pad || pad.isEmpty()) return toast.error("Desenhe sua assinatura.");
    if (!agreed) return toast.error("Confirme que leu e concorda com o documento.");
    if (requireOtp && !/^\d{6}$/.test(code)) return toast.error("Informe o código de 6 dígitos.");

    let signaturePng: string;
    try {
      signaturePng = pad.getTrimmedCanvas().toDataURL("image/png");
    } catch {
      signaturePng = pad.getCanvas().toDataURL("image/png");
    }
    run(() => signDocumentAction({
      documentId,
      code: requireOtp ? code : undefined,
      signerDocument: signerDocument || undefined,
      agreed: true,
      signaturePng,
    }), { key: "sign", onSuccess: () => onOpenChange(false) });
  }

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title="Assinatura eletrônica" description={title} wide>
      <div className="space-y-4">
        <div className="flex flex-col gap-2 rounded-xl border border-primary/20 bg-primary/5 p-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs"><strong>1. Leia o documento completo</strong> antes de assinar.</p>
          <a href={`/api/files/document/${documentId}?kind=original`} target="_blank" rel="noopener noreferrer" onClick={() => setOpened(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">
            Abrir PDF <ExternalLink className="size-3.5" />
          </a>
        </div>

        <FormField label="2. CPF do signatário (opcional)" hint="Aparece no termo de assinatura.">
          <Input value={signerDocument} onChange={(event) => setSignerDocument(event.target.value)} inputMode="numeric" maxLength={18} />
        </FormField>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">3. Desenhe sua assinatura</span>
            <button type="button" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              onClick={() => { padRef.current?.clear(); setHasSignature(false); }}>
              <RotateCcw className="size-3" /> Limpar
            </button>
          </div>
          <div ref={boxRef} className="relative h-40 overflow-hidden rounded-xl border-2 border-dashed border-border bg-white">
            <SignatureCanvas ref={padRef} penColor="#0f172a" minWidth={1.2} maxWidth={2.6} clearOnResize={false}
              onEnd={() => setHasSignature(true)} canvasProps={{ className: "block h-full w-full touch-none cursor-crosshair" }} />
            <div className="pointer-events-none absolute inset-x-8 bottom-8 border-b border-slate-300" />
          </div>
        </div>

        {requireOtp && (
          <div className="space-y-2 rounded-xl border border-border p-3">
            <p className="text-xs font-semibold">4. Confirme com o código enviado ao seu WhatsApp</p>
            <div className="flex gap-2">
              <Input value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000" inputMode="numeric" autoComplete="one-time-code" className="max-w-36 text-center font-mono tracking-[0.3em]" />
              <Button type="button" variant="outline" disabled={busyKey === "code"}
                onClick={() => run(() => requestSignatureCodeAction(documentId), {
                  key: "code", refresh: false, onSuccess: (data) => setCodeSentTo(data.maskedPhone),
                })}>
                {codeSentTo ? "Reenviar código" : "Enviar código"}
              </Button>
            </div>
            {codeSentTo && <p className="text-[11px] text-muted-foreground">Enviado para {codeSentTo}. Válido por 10 minutos.</p>}
          </div>
        )}

        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border p-3 text-xs leading-relaxed">
          <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} className="mt-0.5 size-4 accent-primary" />
          <span>Eu, <strong>{signerName}</strong>, declaro que li integralmente este documento e concordo com todas as suas cláusulas, assinando-o eletronicamente nos termos da MP nº 2.200-2/2001 e da Lei nº 14.063/2020.</span>
        </label>

        {!opened && <p className="text-[11px] text-warning">Dica: abra o PDF para ler antes de assinar.</p>}

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={submit} disabled={busyKey === "sign" || !agreed || !hasSignature || (requireOtp && code.length !== 6)}>
            <ShieldCheck className="size-4" /> {busyKey === "sign" ? "Assinando..." : "Assinar documento"}
          </Button>
        </div>
      </div>
    </FormDialog>
  );
}
