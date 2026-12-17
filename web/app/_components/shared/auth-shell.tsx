import { FileSignature, LifeBuoy, Receipt } from "lucide-react";
import { BrandMark, BrandSymbol } from "./brand";

const HIGHLIGHTS = [
  { icon: Receipt, title: "Faturas com Pix ou cartão", text: "Pague em poucos cliques; a confirmação é automática." },
  { icon: FileSignature, title: "Contratos assinados online", text: "Leia, assine e guarde seus documentos com segurança." },
  { icon: LifeBuoy, title: "Chamados com protocolo", text: "Peça alterações e acompanhe cada resposta." },
];

/** Moldura das telas públicas (login, senha, verificação): painel da marca + formulário */
export function AuthShell({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      {/* Painel da marca (desktop) */}
      <aside className="relative hidden overflow-hidden bg-[var(--brand-panel)] text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
        {/* Símbolo grande como marca d'água */}
        <BrandSymbol className="pointer-events-none absolute -right-28 -bottom-28 size-[34rem] text-white opacity-[0.05]" />

        <BrandMark tone="inverse" />

        <div className="relative max-w-md space-y-8">
          <div className="space-y-3">
            <h2 className="font-heading text-3xl leading-tight font-bold tracking-tight">
              Tudo do seu projeto em um só lugar.
            </h2>
            <p className="text-sm leading-relaxed text-white/70">
              Links, faturas, contratos e atendimento — acompanhe com transparência e resolva sem troca de mensagens soltas.
            </p>
          </div>
          <ul className="space-y-5">
            {HIGHLIGHTS.map(({ icon: Icon, title: itemTitle, text }) => (
              <li key={itemTitle} className="flex gap-3.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/10">
                  <Icon className="size-4.5" strokeWidth={1.75} />
                </span>
                <span>
                  <span className="block text-sm font-semibold">{itemTitle}</span>
                  <span className="block text-xs text-white/65">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-white/50">Acesso seguro · dados protegidos e criptografados</p>
      </aside>

      {/* Formulário */}
      <section className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-sm">
          <BrandMark className="mb-10 lg:hidden" />
          <div className="mb-7 space-y-1.5">
            <h1 className="font-heading text-2xl font-bold tracking-tight">{title}</h1>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>
          {children}
        </div>
      </section>
    </main>
  );
}
