import { Download, Share } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useInstall } from "@/lib/pwa";

/** Convite para instalar o app na tela inicial. Some se já estiver instalado. */
export function InstallCard() {
  const { canPrompt, showIosHint, install } = useInstall();
  if (!canPrompt && !showIosHint) return null;

  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div>
        <h2 className="font-display text-lg font-bold">Instalar o FitTrack</h2>
        <p className="text-sm text-muted-foreground">
          Abra direto da tela inicial, em tela cheia, como um aplicativo.
        </p>
      </div>
      {canPrompt ? (
        <Button className="h-12 w-full" onClick={() => void install()}>
          <Download /> Instalar app
        </Button>
      ) : (
        <p className="flex items-start gap-2 text-sm">
          <Share className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <span>
            No Safari, toque em <strong>Compartilhar</strong> e depois em{" "}
            <strong>Adicionar à Tela de Início</strong>.
          </span>
        </p>
      )}
    </section>
  );
}
