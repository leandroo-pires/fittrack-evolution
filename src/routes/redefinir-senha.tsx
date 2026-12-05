import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/redefinir-senha")({
  ssr: false,
  head: () => pageHead("Nova senha", "Defina uma nova senha para sua conta FitTrack."),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return void toast.error(error.message);
    toast.success("Senha atualizada");
    void navigate({ to: "/treinos" });
  }

  return (
    <main className="flex min-h-screen flex-col justify-center px-6 py-10">
      <div className="mx-auto w-full max-w-sm space-y-4 rounded-2xl border border-border bg-card p-5">
        <h1 className="font-display text-2xl font-bold">Nova senha</h1>
        {loading ? (
          <Loader2 className="mx-auto animate-spin text-primary" />
        ) : !user ? (
          <p className="text-sm text-muted-foreground">
            Link inválido ou expirado. Peça um novo link na tela de login.
          </p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="new-password">Nova senha</Label>
              <Input
                id="new-password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-12"
              />
            </div>
            <Button type="submit" disabled={busy} className="h-12 w-full text-base font-semibold">
              {busy && <Loader2 className="animate-spin" />} Salvar senha
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}
