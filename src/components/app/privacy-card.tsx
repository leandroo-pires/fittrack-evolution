import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Download, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { deleteMyAccount, exportMyData } from "@/lib/account";
import { errorMessage } from "@/lib/errors";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";

const CONFIRM_WORD = "EXCLUIR";

export function PrivacyCard() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [exporting, setExporting] = useState(false);
  const [open, setOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);

  async function doExport() {
    if (!user) return;
    setExporting(true);
    try {
      await exportMyData(user.id);
      toast.success("Arquivo gerado");
    } catch (e) {
      toast.error(errorMessage(e, "Não foi possível exportar os dados"));
    } finally {
      setExporting(false);
    }
  }

  async function doDelete() {
    if (!user || confirmText.trim().toUpperCase() !== CONFIRM_WORD) return;
    setDeleting(true);
    try {
      await deleteMyAccount(user.id);
    } catch (e) {
      setDeleting(false);
      toast.error(errorMessage(e, "Não foi possível excluir a conta"));
      return;
    }
    // Conta já apagada: limpa a sessão e o que ficou salvo neste aparelho.
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    Object.keys(localStorage)
      .filter((k) => k.startsWith("fittrack:"))
      .forEach((k) => localStorage.removeItem(k));
    qc.clear();
    setOpen(false);
    toast.success("Conta excluída. Seus dados foram apagados.");
    void navigate({ to: "/login" });
  }

  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div>
        <h2 className="flex items-center gap-2 font-display text-lg font-bold">
          <ShieldCheck className="h-5 w-5 text-primary" /> Privacidade e dados
        </h2>
        <p className="text-sm text-muted-foreground">
          Suas fotos de evolução são privadas. Veja o que guardamos e como apagar tudo.
        </p>
      </div>
      <Button asChild variant="secondary" className="h-11 w-full">
        <Link to="/privacidade">Política de privacidade</Link>
      </Button>
      <Button variant="secondary" className="h-11 w-full" onClick={doExport} disabled={exporting}>
        {exporting ? <Loader2 className="animate-spin" /> : <Download />} Baixar meus dados (JSON)
      </Button>
      <Button
        variant="ghost"
        className="h-11 w-full text-destructive"
        onClick={() => {
          setConfirmText("");
          setOpen(true);
        }}
      >
        <Trash2 /> Excluir minha conta
      </Button>

      <Dialog open={open} onOpenChange={(o) => !deleting && setOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir conta definitivamente?</DialogTitle>
            <DialogDescription>
              Isso apaga sua conta, exercícios, fichas, histórico de treinos, medidas e todas as
              fotos. Não dá para desfazer. Se quiser, baixe seus dados antes.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <label htmlFor="confirm-delete" className="text-sm text-muted-foreground">
              Digite <strong className="text-foreground">{CONFIRM_WORD}</strong> para confirmar:
            </label>
            <Input
              id="confirm-delete"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              autoCapitalize="characters"
              autoComplete="off"
              className="h-12"
            />
            <Button
              variant="destructive"
              className="h-12 w-full"
              onClick={doDelete}
              disabled={deleting || confirmText.trim().toUpperCase() !== CONFIRM_WORD}
            >
              {deleting ? <Loader2 className="animate-spin" /> : <Trash2 />} Excluir tudo
            </Button>
            <Button
              variant="secondary"
              className="h-11 w-full"
              onClick={() => setOpen(false)}
              disabled={deleting}
            >
              Cancelar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
