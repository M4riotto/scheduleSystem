"use client";

import { useState } from "react";

/** Calcula o SHA-256 do arquivo NO NAVEGADOR (o arquivo não é enviado a lugar nenhum) */
export function HashChecker({ originalHash, signedHash }: { originalHash: string; signedHash: string | null }) {
  const [result, setResult] = useState<string | null>(null);

  async function check(file: File) {
    const buffer = await file.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", buffer);
    const hex = Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
    if (hex === signedHash) setResult("✓ Arquivo idêntico ao PDF assinado.");
    else if (hex === originalHash) setResult("✓ Arquivo idêntico ao documento original (antes da assinatura).");
    else setResult("✗ O arquivo NÃO confere. Ele foi alterado ou é outro documento.");
  }

  return (
    <div className="space-y-2 rounded-xl border border-border p-3">
      <p className="text-xs font-semibold">Conferir um arquivo</p>
      <input type="file" accept="application/pdf" className="text-xs" onChange={(event) => event.target.files?.[0] && void check(event.target.files[0])} />
      {result && <p className={`text-xs font-medium ${result.startsWith("✓") ? "text-success" : "text-destructive"}`}>{result}</p>}
    </div>
  );
}
