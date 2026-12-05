import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Download, Loader2, LogOut } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/page-header";
import { InstallCard } from "@/components/app/install-card";
import { PrivacyCard } from "@/components/app/privacy-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { profileQuery } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { pageHead } from "@/lib/head";
import { errorMessage } from "@/lib/errors";
import type { Profile } from "@/lib/types";

export const Route = createFileRoute("/_app/perfil")({
  head: () => pageHead("Perfil", "Seu perfil e importação de fichas no FitTrack."),
  component: ProfilePage,
});

function ProfilePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const {
    data: profile,
    isLoading,
    error,
  } = useQuery({ ...profileQuery(user?.id ?? ""), enabled: !!user });

  async function logout() {
    await supabase.auth.signOut();
    qc.clear();
    void navigate({ to: "/login" });
  }

  return (
    <>
      <PageHeader title="Perfil" subtitle={user?.email ?? ""} />
      <div className="space-y-4 p-4">
        {isLoading && <Loader2 className="mx-auto mt-10 animate-spin text-primary" />}
        {error && <p className="text-sm text-destructive">Não foi possível carregar o perfil.</p>}
        {profile && <ProfileForm key={profile.id} profile={profile} />}
        <ImportCard />
        <InstallCard />
        <PrivacyCard />
        <Button variant="secondary" className="h-12 w-full text-destructive" onClick={logout}>
          <LogOut /> Sair da conta
        </Button>
      </div>
    </>
  );
}

function ProfileForm({ profile }: { profile: Profile }) {
  const qc = useQueryClient();
  const [username, setUsername] = useState(profile.username);
  const [fullName, setFullName] = useState(profile.full_name ?? "");

  const save = useMutation({
    mutationFn: async () => {
      const u = username.trim().toLowerCase();
      if (!/^[a-z0-9_]{3,30}$/.test(u))
        throw new Error("Usuário: 3 a 30 caracteres (letras, números e _)");
      const { error } = await supabase
        .from("profiles")
        .update({ username: u, full_name: fullName.trim() || null })
        .eq("id", profile.id);
      if (error)
        throw error.code === "23505" ? new Error("Esse nome de usuário já está em uso") : error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["profile"] });
      toast.success("Perfil atualizado");
    },
    onError: (e) => toast.error(errorMessage(e, "Erro ao salvar")),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div className="space-y-1.5">
        <Label htmlFor="p-user">Nome de usuário</Label>
        <Input
          id="p-user"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoCapitalize="none"
          className="h-11"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="p-name">Nome</Label>
        <Input
          id="p-name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          className="h-11"
        />
      </div>
      <Button type="submit" className="h-12 w-full" disabled={save.isPending}>
        {save.isPending && <Loader2 className="animate-spin" />} Salvar perfil
      </Button>
    </form>
  );
}

function ImportCard() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [code, setCode] = useState("");

  const importCode = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("import_workout", { p_code: code.trim() });
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["workouts"] });
      await qc.invalidateQueries({ queryKey: ["exercises"] });
      toast.success("Ficha importada!");
      setCode("");
      void navigate({ to: "/treinos" });
    },
    onError: (e) => toast.error(errorMessage(e, "Erro ao importar")),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (code.trim()) importCode.mutate();
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div>
        <h2 className="font-display text-lg font-bold">Importar ficha</h2>
        <p className="text-sm text-muted-foreground">
          Digite o código que um amigo compartilhou. Você recebe uma cópia independente, com os
          exercícios.
        </p>
      </div>
      <Input
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        placeholder="Ex.: K7M2QX"
        maxLength={12}
        autoCapitalize="characters"
        className="h-12 text-center font-display text-xl tracking-widest"
        aria-label="Código da ficha"
      />
      <Button type="submit" className="h-12 w-full" disabled={importCode.isPending || !code.trim()}>
        {importCode.isPending ? <Loader2 className="animate-spin" /> : <Download />} Importar
      </Button>
    </form>
  );
}
