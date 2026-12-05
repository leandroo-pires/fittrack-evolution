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
    <main className="relative flex min-h-screen flex-col justify-center overflow-hidden px-6 py-10">
      <div className="pointer-events-none absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-primary/20 blur-3xl" />
      <div className="relative mx-auto w-full max-w-sm">
        <div className="mb-8 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-primary text-primary-foreground shadow-glow">
            <Dumbbell className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight">FitTrack</h1>
            <p className="text-sm text-muted-foreground">Treine. Registre. Evolua.</p>
          </div>
        </div>
        {!supabaseConfigured && (
          <p className="mb-4 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm">
            Conexão com o Supabase não configurada (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).
          </p>
        )}
        {resetSent ? (
          <div className="rounded-2xl border border-border bg-card p-6 text-center">
            <h2 className="font-display text-xl font-bold">Verifique seu e-mail</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Se houver uma conta para {email}, enviamos um link para redefinir a senha.
            </p>
            <Button variant="secondary" className="mt-4 h-11" onClick={() => setResetSent(false)}>
              Voltar
            </Button>
          </div>
        ) : sent ? (
          <div className="rounded-2xl border border-border bg-card p-6 text-center">
            <h2 className="font-display text-xl font-bold">Confirme seu e-mail</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Enviamos um link para {email}. Abra-o para ativar sua conta.
            </p>
            <Button
              variant="secondary"
              className="mt-4"
              onClick={() => {
                setSent(false);
                setMode("login");
              }}
            >
              Voltar
            </Button>
          </div>
        ) : (
          <form
            onSubmit={submit}
            className="space-y-4 rounded-2xl border border-border bg-card p-5"
          >
            <Tabs value={mode} onValueChange={(v) => setMode(v as "login" | "signup")}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="login">Entrar</TabsTrigger>
                <TabsTrigger value="signup">Cadastrar</TabsTrigger>
              </TabsList>
            </Tabs>
            {mode === "signup" && (
              <div className="space-y-1.5">
                <Label htmlFor="name">Nome</Label>
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-12"
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="email">E-mail</Label>
              <Input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-12"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Senha</Label>
              <Input
                id="password"
                type="password"
                required
                minLength={6}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-12"
              />
            </div>
            {mode === "signup" && (
              <p className="text-xs text-muted-foreground">
                Ao criar a conta, você concorda com a{" "}
                <Link to="/privacidade" className="text-primary underline underline-offset-4">
                  Política de privacidade
                </Link>
                . Suas fotos de evolução ficam privadas e você pode excluir tudo quando quiser.
              </p>
            )}
            <Button type="submit" disabled={busy} className="h-12 w-full text-base font-semibold">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === "login" ? "Entrar" : "Criar conta"}
            </Button>
            {mode === "login" && (
              <button
                type="button"
                onClick={forgotPassword}
                disabled={busy}
                className="min-h-11 w-full text-sm text-muted-foreground underline-offset-4 hover:underline"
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
