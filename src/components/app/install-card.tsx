import { Download, Share, TrendingUp } from "lucide-react";
import { useInstall } from "@/lib/pwa";

/** Convite para instalar o app na tela inicial. Some se já estiver instalado. */
export function InstallCard() {
  const { canPrompt, showIosHint, install } = useInstall();
  if (!canPrompt && !showIosHint) return null;

  return (
    <section className="ft-card flex items-center gap-3 p-3.5">
      <div className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[13px] bg-emerald-400 text-[#052e22]">
        <TrendingUp className="h-5 w-5" strokeWidth={2.2} />
      </div>
      <div className="mr-auto min-w-0">
        <strong className="block text-xs font-bold text-foreground">FitTrack no seu celular</strong>
        {canPrompt ? (
          <span className="mt-0.5 block text-[10px] text-zinc-400">
            Instale o app para acesso rápido
          </span>
        ) : (
          <span className="mt-0.5 flex items-center gap-1 text-[10px] text-zinc-400">
            <Share className="h-3 w-3 shrink-0 text-emerald-400" />
            Safari: Compartilhar → Tela de Início
          </span>
        )}
      </div>
      {canPrompt && (
        <button
          type="button"
          onClick={() => void install()}
          className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-[12px] border border-emerald-400/25 bg-emerald-500/15 px-3 text-[11px] font-bold text-emerald-400 transition-colors hover:bg-emerald-500/25"
        >
          <Download className="h-3.5 w-3.5" /> Instalar
        </button>
      )}
    </section>
  );
}
