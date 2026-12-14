import { useState } from "react";
import { Dumbbell, ExternalLink, Maximize2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const DIRECT_VIDEO = /\.(mp4|webm|mov)(\?.*)?$/i;

/**
 * Mídia do exercício. Sempre mostra a imagem/GIF INTEIRA (object-contain), sem cortar.
 * - padrão: preenche a caixa dada em `className` (ex.: "h-full w-full"), com bordas se a proporção diferir;
 * - `natural`: a altura acompanha a proporção da mídia (limite com `max-h-*` em `className`).
 */
export function ExerciseMedia({
  url,
  type,
  className,
  natural = false,
  controls = false,
}: {
  url: string | null;
  type: string | null;
  className?: string;
  natural?: boolean;
  controls?: boolean;
}) {
  if (!url) {
    return (
      <div
        className={cn(
          "flex items-center justify-center bg-muted text-muted-foreground",
          natural ? "h-[170px] w-full" : className,
        )}
      >
        <Dumbbell className="h-8 w-8" />
      </div>
    );
  }
  const fit = natural ? "block h-auto w-full object-contain" : "object-contain";
  if (type === "video_url") {
    if (DIRECT_VIDEO.test(url)) {
      return (
        <video
          src={url}
          className={cn(fit, className)}
          autoPlay
          loop
          muted
          playsInline
          controls={controls}
        />
      );
    }
    return (
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className={cn(
          "flex flex-col items-center justify-center gap-1 bg-muted text-xs text-primary",
          natural ? "h-[170px] w-full" : className,
        )}
      >
        <ExternalLink className="h-6 w-6" /> Ver vídeo
      </a>
    );
  }
  return <img src={url} alt="" loading="lazy" className={cn(fit, className)} />;
}

/** Botão "Ampliar": abre a mídia em tela cheia para ver a execução completa. */
export function MediaViewer({
  url,
  type,
  name,
}: {
  url: string | null;
  type: string | null;
  name: string;
}) {
  const [open, setOpen] = useState(false);
  if (!url || (type === "video_url" && !DIRECT_VIDEO.test(url))) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Ampliar demonstração de ${name}`}
        className="inline-flex h-11 items-center gap-1.5 rounded-[12px] px-3 text-[11px] font-bold text-emerald-400 transition-colors hover:bg-emerald-500/10"
      >
        <Maximize2 className="h-3.5 w-3.5" /> Ampliar
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-[min(96vw,820px)] gap-2 rounded-[20px] border-white/[0.08] bg-[#09090b] p-2 sm:max-w-[min(96vw,820px)]">
          <DialogTitle className="px-2 pt-2 text-sm font-bold">{name}</DialogTitle>
          <DialogDescription className="sr-only">
            Demonstração ampliada do exercício
          </DialogDescription>
          <div className="flex items-center justify-center overflow-hidden rounded-[14px] bg-black">
            <ExerciseMedia url={url} type={type} natural controls className="max-h-[78svh]" />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
