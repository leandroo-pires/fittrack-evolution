import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ChevronRight, Download, Loader2, Shield, Trash2 } from "lucide-react";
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
    <section className="space-y-1">
      <p className="ft-eyebrow mb-2 px-1">PRIVACIDADE E DADOS</p>
      <div className="ft-card divide-y divide-white/[0.08] px-3.5">
        <Link
          to="/privacidade"
          className="grid min-h-[62px] grid-cols-[40px_1fr_20px] items-center gap-3 py-2 text-left"
        >
          <span className="grid h-10 w-10 place-items-center rounded-[13px] border border-white/[0.08] bg-[#18181b] text-zinc-400">
            <Shield className="h-4 w-4" />
          </span>
          <span>
            <strong className="block text-xs font-bold text-zinc-100">
              Política de privacidade
            </strong>
            <small className="mt-0.5 block text-[10px] text-zinc-500">
              Fotos privadas e controle total dos dados
            </small>
          </span>
          <ChevronRight className="h-4 w-4 text-zinc-500" />
        </Link>

        <button
          type="button"
          onClick={doExport}
          disabled={exporting}
          className="grid min-h-[62px] w-full grid-cols-[40px_1fr_20px] items-center gap-3 py-2 text-left"
        >
          <span className="grid h-10 w-10 place-items-center rounded-[13px] border border-white/[0.08] bg-[#18181b] text-zinc-400">
            {exporting ? (
              <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
            ) : (
              <Download className="h-4 w-4" />
            )}
          </span>
          <span>
            <strong className="block text-xs font-bold text-zinc-100">
              Baixar meus dados (JSON)
            </strong>
            <small className="mt-0.5 block text-[10px] text-zinc-500">
              Exporta perfil, fichas, histórico e medidas
            </small>
          </span>
          <ChevronRight className="h-4 w-4 text-zinc-500" />
        </button>

        <button
          type="button"
          onClick={() => {
            setConfirmText("");
            setOpen(true);
          }}
          className="grid min-h-[62px] w-full grid-cols-[40px_1fr_20px] items-center gap-3 py-2 text-left"
        >
          <span className="grid h-10 w-10 place-items-center rounded-[13px] border border-rose-500/20 bg-rose-500/10 text-rose-400">
            <Trash2 className="h-4 w-4" />
          </span>
          <span>
            <strong className="block text-xs font-bold text-rose-400">Excluir minha conta</strong>
            <small className="mt-0.5 block text-[10px] text-zinc-500">
              Apaga definitivamente conta, fotos e treinos
            </small>
          </span>
          <ChevronRight className="h-4 w-4 text-zinc-500" />
        </button>
      </div>

      <Dialog open={open} onOpenChange={(o) => !deleting && setOpen(o)}>
        <DialogContent className="max-w-[400px] rounded-[22px] border-white/[0.08] bg-[#121215]">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">Excluir conta definitivamente?</DialogTitle>
            <DialogDescription className="text-xs leading-relaxed text-zinc-400">
              Isso apaga sua conta, exercícios, fichas, histórico de treinos, medidas e todas as
              fotos. Não dá para desfazer. Se quiser, baixe seus dados antes.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <label htmlFor="confirm-delete" className="text-xs text-zinc-400">
              Digite <strong className="text-foreground">{CONFIRM_WORD}</strong> para confirmar:
            </label>
            <Input
              id="confirm-delete"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              autoCapitalize="characters"
              autoComplete="off"
              className="h-12 rounded-[13px] border-white/[0.08] bg-[#1b1b1f]"
            />
            <Button
              variant="destructive"
              className="h-12 w-full rounded-[14px]"
              onClick={doDelete}
              disabled={deleting || confirmText.trim().toUpperCase() !== CONFIRM_WORD}
            >
              {deleting ? <Loader2 className="animate-spin" /> : <Trash2 />} Excluir tudo
            </Button>
            <Button
              variant="secondary"
              className="h-11 w-full rounded-[14px] bg-[#18181b]"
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
