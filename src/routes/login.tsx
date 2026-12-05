import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Dumbbell, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/login")({
  ssr: false,
  head: () => pageHead("Entrar", "Entre ou crie sua conta no FitTrack."),
  component: LoginPage,
});

function LoginPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  useEffect(() => {
    if (user) void navigate({ to: "/treinos" });
  }, [user, navigate]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin, data: { full_name: name } },
        });
        if (error) throw error;
        if (!data.session) setSent(true);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível continuar");
    } finally {
      setBusy(false);
    }
  }

  async function forgotPassword() {
    if (!email) return void toast.error("Digite seu e-mail primeiro");
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/redefinir-senha`,
    });
    setBusy(false);
    if (error) return void toast.error(error.message);
    setResetSent(true);
  }

  return (
    <main className="relative mx-auto flex min-h-svh w-full max-w-[430px] flex-col justify-center overflow-hidden bg-background px-5 py-10 min-[500px]:shadow-[0_0_80px_rgba(0,0,0,0.85)]">
      <div className="pointer-events-none absolute -top-36 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-emerald-500/15 blur-3xl" />
      <div className="relative mx-auto w-full">
        <div className="mb-8 flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-[16px] bg-gradient-primary text-[#031a12] shadow-glow">
            <Dumbbell className="h-6 w-6" strokeWidth={2.2} />
          </div>
          <div>
            <p className="ft-eyebrow mb-1">PERFORMANCE & EVOLUÇÃO</p>
            <h1 className="text-[28px] font-extrabold leading-none tracking-[-0.04em]">FitTrack</h1>
          </div>
        </div>
        {!supabaseConfigured && (
          <p className="mb-4 rounded-[16px] border border-destructive/40 bg-destructive/10 p-3.5 text-sm">
            Conexão com o Supabase não configurada (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).
          </p>
        )}
        {resetSent ? (
          <div className="ft-card p-6 text-center">
            <h2 className="text-xl font-bold tracking-[-0.03em]">Verifique seu e-mail</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Se houver uma conta para {email}, enviamos um link para redefinir a senha.
            </p>
            <Button
              variant="secondary"
              className="mt-5 h-12 w-full rounded-[14px] bg-[#18181b]"
              onClick={() => setResetSent(false)}
            >
              Voltar
            </Button>
          </div>
        ) : sent ? (
          <div className="ft-card p-6 text-center">
            <h2 className="text-xl font-bold tracking-[-0.03em]">Confirme seu e-mail</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Enviamos um link para {email}. Abra-o para ativar sua conta.
            </p>
            <Button
              variant="secondary"
              className="mt-5 h-12 w-full rounded-[14px] bg-[#18181b]"
              onClick={() => {
                setSent(false);
                setMode("login");
              }}
            >
              Voltar
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="ft-card space-y-4 p-5">
            <Tabs value={mode} onValueChange={(v) => setMode(v as "login" | "signup")}>
              <TabsList className="grid h-11 w-full grid-cols-2 rounded-[14px] bg-[#18181b] p-1">
                <TabsTrigger
                  value="login"
                  className="rounded-[10px] text-xs font-bold data-[state=active]:bg-emerald-500 data-[state=active]:text-[#031a12]"
                >
                  Entrar
                </TabsTrigger>
                <TabsTrigger
                  value="signup"
                  className="rounded-[10px] text-xs font-bold data-[state=active]:bg-emerald-500 data-[state=active]:text-[#031a12]"
                >
                  Cadastrar
                </TabsTrigger>
              </TabsList>
            </Tabs>
            {mode === "signup" && (
              <div className="space-y-1.5">
                <Label htmlFor="name" className="text-xs font-semibold text-zinc-400">
                  Nome
                </Label>
                <Input
                  id="name"
                  placeholder="Como quer ser chamado"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-12 rounded-[13px] border-white/[0.08] bg-[#1b1b1f] focus-visible:border-emerald-500"
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-xs font-semibold text-zinc-400">
                E-mail
              </Label>
              <Input
                id="email"
                type="email"
                required
                autoComplete="email"
                placeholder="voce@exemplo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-12 rounded-[13px] border-white/[0.08] bg-[#1b1b1f] focus-visible:border-emerald-500"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-xs font-semibold text-zinc-400">
                Senha
              </Label>
              <Input
                id="password"
                type="password"
                required
                minLength={6}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                placeholder="Mínimo 6 caracteres"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-12 rounded-[13px] border-white/[0.08] bg-[#1b1b1f] focus-visible:border-emerald-500"
              />
            </div>
            {mode === "signup" && (
              <p className="text-xs leading-relaxed text-zinc-500">
                Ao criar a conta, você concorda com a{" "}
                <Link to="/privacidade" className="text-emerald-400 underline underline-offset-4">
                  Política de privacidade
                </Link>
                . Suas fotos de evolução ficam privadas e você pode excluir tudo quando quiser.
              </p>
            )}
            <Button
              type="submit"
              disabled={busy}
              className="ft-cta h-[50px] w-full rounded-[15px] text-sm transition-transform hover:bg-emerald-400 active:scale-[0.985]"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === "login" ? "Entrar" : "Criar conta"}
            </Button>
            {mode === "login" && (
              <button
                type="button"
                onClick={forgotPassword}
                disabled={busy}
                className="min-h-11 w-full text-xs font-semibold text-zinc-400 underline-offset-4 hover:text-emerald-400 hover:underline"
              >
                Esqueci minha senha
              </button>
            )}
          </form>
        )}
      </div>
    </main>
  );
}
