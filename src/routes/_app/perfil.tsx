import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Camera, Download, Loader2, LogOut, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/page-header";
import { InstallCard } from "@/components/app/install-card";
import { PrivacyCard } from "@/components/app/privacy-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { exercisesQuery, profileQuery, workoutLogsQuery, workoutsQuery } from "@/lib/queries";
import { removeUserAvatar, uploadUserAvatar } from "@/lib/avatar";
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
  const userId = user?.id ?? "";
  const navigate = useNavigate();
  const qc = useQueryClient();
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const {
    data: profile,
    isLoading,
    error,
  } = useQuery({ ...profileQuery(userId), enabled: !!user });
  const { data: workouts = [] } = useQuery({ ...workoutsQuery(userId), enabled: !!user });
  const { data: exercises = [] } = useQuery({ ...exercisesQuery(), enabled: !!user });
  const { data: logs = [] } = useQuery({
    ...workoutLogsQuery(userId, "2020-01-01T00:00:00.000Z"),
    enabled: !!user,
  });

  const initials = useMemo(() => {
    const src = (profile?.full_name?.trim() || profile?.username || user?.email || "FT").trim();
    const parts = src.split(/\s+/);
    if (parts.length >= 2) return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase();
    return src.slice(0, 2).toUpperCase();
  }, [profile, user?.email]);

  const uploadAvatar = useMutation({
    mutationFn: (file: File) => uploadUserAvatar(userId, file),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["profile"] });
      toast.success("Foto de perfil atualizada");
    },
    onError: (e) => toast.error(errorMessage(e, "Erro ao atualizar foto")),
  });

  const deleteAvatar = useMutation({
    mutationFn: () => removeUserAvatar(userId),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["profile"] });
      toast.success("Foto de perfil removida");
    },
    onError: (e) => toast.error(errorMessage(e, "Erro ao remover foto")),
  });

  const busyAvatar = uploadAvatar.isPending || deleteAvatar.isPending;

  function handleAvatarChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !userId) return;
    uploadAvatar.mutate(file);
  }

  async function logout() {
    await supabase.auth.signOut();
    qc.clear();
    void navigate({ to: "/login" });
  }

  return (
    <div className="ft-screen">
      <PageHeader eyebrow="ÁREA DO ATLETA" title="Perfil" />

      <div className="space-y-4 px-[18px] pb-4 pt-1 lg:columns-2 lg:gap-4 lg:space-y-0 lg:px-0 lg:[&>*]:mb-4 lg:[&>*]:break-inside-avoid">
        {isLoading && <Loader2 className="mx-auto mt-10 animate-spin text-emerald-400" />}
        {error && <p className="text-sm text-rose-400">Não foi possível carregar o perfil.</p>}

        {profile && (
          <>
            {/* Hero do Atleta */}
            <section className="flex items-center gap-3.5 px-0.5 pb-1">
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={busyAvatar}
                  aria-label="Alterar foto de perfil"
                  className="group relative grid h-[67px] w-[67px] place-items-center overflow-hidden rounded-[22px] bg-gradient-to-br from-emerald-300 to-emerald-500 text-[20px] font-extrabold text-[#042f22] transition-opacity hover:opacity-95 focus:outline-none focus:ring-2 focus:ring-emerald-400/60 disabled:opacity-70"
                >
                  {profile.avatar_url ? (
                    <img
                      src={profile.avatar_url}
                      alt={profile.full_name?.trim() || profile.username}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    initials
                  )}
                  {busyAvatar && (
                    <span className="absolute inset-0 grid place-items-center bg-black/60">
                      <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={busyAvatar}
                  aria-label="Selecionar foto de perfil"
                  className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#09090b] bg-emerald-400 text-[#042f22] shadow-sm transition-transform hover:scale-105 disabled:opacity-60"
                >
                  <Camera className="h-3 w-3" />
                </button>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleAvatarChange}
                  className="hidden"
                />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-[20px] font-bold tracking-[-0.03em]">
                  {profile.full_name?.trim() || profile.username}
                </h2>
                <p className="mb-2 truncate text-xs text-zinc-500">
                  @{profile.username} · {user?.email}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-1.5 rounded-[7px] bg-emerald-500/10 px-2 py-1 text-[9px] font-bold uppercase tracking-[0.06em] text-emerald-400">
                    ATLETA FITTRACK
                  </div>
                  {profile.avatar_url && (
                    <button
                      type="button"
                      onClick={() => deleteAvatar.mutate()}
                      disabled={busyAvatar}
                      className="inline-flex items-center gap-1 rounded-[7px] border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[10px] font-semibold text-zinc-400 transition-colors hover:border-rose-500/30 hover:text-rose-400 disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" /> Remover foto
                    </button>
                  )}
                </div>
              </div>
            </section>

            {/* Estatísticas Rápidas */}
            <div className="grid grid-cols-3 border-y border-white/[0.08] py-3.5 text-center">
              <div className="border-r border-white/[0.08]">
                <strong className="block text-[17px] font-bold tabular-nums">{logs.length}</strong>
                <span className="text-[10px] text-zinc-500">Treinos</span>
              </div>
              <div className="border-r border-white/[0.08]">
                <strong className="block text-[17px] font-bold tabular-nums">
                  {workouts.length}
                </strong>
                <span className="text-[10px] text-zinc-500">Fichas</span>
              </div>
              <div>
                <strong className="block text-[17px] font-bold tabular-nums">
                  {exercises.length}
                </strong>
                <span className="text-[10px] text-zinc-500">Exercícios</span>
              </div>
            </div>
          </>
        )}

        {/* Importar Ficha por Código (Card Emerald Figma) */}
        <ImportCard />

        {/* Banner PWA */}
        <InstallCard />

        {/* Edição de Dados da Conta */}
        {profile && <ProfileForm key={profile.id} profile={profile} />}

        {/* Privacidade e Exportação */}
        <PrivacyCard />

        <button
          type="button"
          onClick={logout}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-[15px] border border-rose-500/20 bg-rose-500/[0.08] text-xs font-bold text-rose-400 transition-colors hover:bg-rose-500/15"
        >
          <LogOut className="h-4 w-4" /> Sair da conta
        </button>

        <p className="pt-2 text-center text-[9px] font-bold uppercase tracking-[0.13em] text-zinc-700">
          FITTRACK · PWA
        </p>
      </div>
    </div>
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
    <section className="space-y-2">
      <p className="ft-eyebrow px-1">CONTA E DADOS</p>
      <form onSubmit={submit} className="ft-card space-y-3.5 p-4">
        <div className="space-y-1.5">
          <Label htmlFor="p-user" className="text-xs font-semibold text-zinc-400">
            Nome de usuário
          </Label>
          <Input
            id="p-user"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoCapitalize="none"
            className="h-11 rounded-[13px] border-white/[0.08] bg-[#1b1b1f]"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="p-name" className="text-xs font-semibold text-zinc-400">
            Nome completo
          </Label>
          <Input
            id="p-name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="h-11 rounded-[13px] border-white/[0.08] bg-[#1b1b1f]"
          />
        </div>
        <Button
          type="submit"
          variant="secondary"
          className="h-11 w-full rounded-[13px] bg-[#18181b] text-xs font-bold hover:bg-zinc-800"
          disabled={save.isPending}
        >
          {save.isPending && <Loader2 className="animate-spin" />} Salvar alterações
        </Button>
      </form>
    </section>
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
    <form
      onSubmit={submit}
      className="rounded-[20px] border border-emerald-400/20 bg-gradient-to-br from-emerald-500/[0.11] via-[#121215] to-[#121215] p-4"
    >
      <div className="mb-3 grid h-[38px] w-[38px] place-items-center rounded-[12px] bg-emerald-500/15 text-emerald-400">
        <Download className="h-[18px] w-[18px]" />
      </div>
      <p className="ft-eyebrow mb-1">TREINE EM CONJUNTO</p>
      <h3 className="mb-1 text-base font-bold tracking-[-0.02em]">Importar ficha por código</h3>
      <p className="mb-3.5 text-[11px] leading-relaxed text-zinc-400">
        Insira o código compartilhado por um amigo para copiar a ficha e os exercícios.
      </p>
      <div className="flex gap-2">
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="Ex.: K7M2QX"
          maxLength={12}
          autoCapitalize="characters"
          aria-label="Código da ficha"
          className="h-12 min-w-0 flex-1 rounded-[13px] border border-white/[0.08] bg-[#0e0e11] px-3.5 text-xs font-bold uppercase tracking-widest text-foreground outline-hidden placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-zinc-600 focus:border-emerald-500"
        />
        <button
          type="submit"
          disabled={importCode.isPending || !code.trim()}
          className="inline-flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-[13px] bg-emerald-500 px-4 text-xs font-extrabold text-[#042f22] transition-opacity disabled:opacity-45"
        >
          {importCode.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Importar
        </button>
      </div>
    </form>
  );
}
