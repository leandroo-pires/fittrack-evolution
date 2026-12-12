import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { format, formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ChevronDown, ChevronLeft, Copy, Download, Loader2, UserMinus } from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/app/user-avatar";
import { formatDurationLabel } from "@/lib/cardio-timer";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import {
  friendStatsQuery,
  friendsQuery,
  friendWorkoutsQuery,
  type FriendStats,
  type FriendWorkout,
} from "@/lib/friends";
import { pageHead } from "@/lib/head";
import { supabase } from "@/lib/supabase";
import { isCardioGroup } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/amigo/$friendId")({
  head: () => pageHead("Amigo", "Progresso e fichas de um amigo no FitTrack."),
  component: FriendPage,
});

function FriendPage() {
  const { friendId } = Route.useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: friends = [], isLoading: loadingFriends } = useQuery({
    ...friendsQuery(user?.id ?? ""),
    enabled: !!user,
  });
  const friend = friends.find((f) => f.friend_id === friendId && f.direction === "friend");

  const stats = useQuery({ ...friendStatsQuery(friendId), enabled: !!friend });
  const workouts = useQuery({ ...friendWorkoutsQuery(friendId), enabled: !!friend });

  const remove = useMutation({
    mutationFn: async () => {
      if (!friend) return;
      const { error } = await supabase.from("friendships").delete().eq("id", friend.friendship_id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["friends"] });
      toast.success("Amizade desfeita");
      void navigate({ to: "/amigos" });
    },
    onError: (e) => toast.error(errorMessage(e, "Não foi possível desfazer a amizade")),
  });

  if (loadingFriends) return <Loader2 className="mx-auto mt-20 animate-spin text-emerald-400" />;

  if (!friend)
    return (
      <div className="ft-screen px-[18px] pt-10 text-center lg:px-0">
        <p className="text-sm text-zinc-400">Este perfil não está na sua lista de amigos.</p>
        <Link
          to="/amigos"
          className="mt-4 inline-flex h-11 items-center text-sm font-semibold text-emerald-400"
        >
          Voltar para Amigos
        </Link>
      </div>
    );

  const displayName = friend.full_name || `@${friend.username}`;

  return (
    <div className="ft-screen">
      <header className="px-[18px] pb-4 pt-5 lg:px-0 lg:pb-7 lg:pt-10">
        <Link
          to="/amigos"
          className="-ml-2 mb-3 inline-flex h-11 items-center gap-1 rounded-[12px] px-2 text-xs font-semibold text-zinc-400 hover:text-foreground"
        >
          <ChevronLeft className="h-4 w-4" /> Amigos
        </Link>
        <div className="flex items-center gap-3.5">
          <UserAvatar
            name={displayName}
            url={friend.avatar_url}
            className="h-16 w-16 rounded-[20px] text-base"
          />
          <div className="min-w-0">
            <h1 className="truncate text-[26px] font-bold leading-tight tracking-[-0.04em] lg:text-[32px]">
              {displayName}
            </h1>
            <p className="text-xs text-zinc-500">
              @{friend.username}
              {stats.data?.member_since &&
                ` · no FitTrack desde ${format(new Date(stats.data.member_since), "MMM/yyyy", { locale: ptBR })}`}
            </p>
          </div>
        </div>
      </header>

      <div className="space-y-4 px-[18px] pb-6 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start lg:gap-5 lg:space-y-0 lg:px-0">
        <div className="space-y-4">
          {stats.isLoading && <Loader2 className="mx-auto mt-8 animate-spin text-emerald-400" />}
          {stats.error && (
            <p className="text-sm text-rose-400">Não foi possível carregar as estatísticas.</p>
          )}
          {stats.data && <StatsBlock s={stats.data} />}
        </div>

        <div className="space-y-4">
          <section>
            <h2 className="mb-2 text-[10px] font-bold uppercase tracking-[0.09em] text-zinc-500">
              FICHAS DE TREINO
            </h2>
            {workouts.isLoading && (
              <Loader2 className="mx-auto mt-6 animate-spin text-emerald-400" />
            )}
            {workouts.data?.length === 0 && (
              <div className="ft-card border-dashed p-6 text-center text-xs text-zinc-500">
                Nenhuma ficha cadastrada ainda.
              </div>
            )}
            <ul className="space-y-3">
              {workouts.data?.map((w) => (
                <li key={w.id}>
                  <FriendWorkoutCard w={w} />
                </li>
              ))}
            </ul>
          </section>

          <button
            type="button"
            disabled={remove.isPending}
            onClick={() => {
              if (confirm(`Desfazer a amizade com ${displayName}?`)) remove.mutate();
            }}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-[14px] border border-rose-500/20 bg-rose-500/[0.06] text-xs font-bold text-rose-400 hover:bg-rose-500/10"
          >
            <UserMinus className="h-4 w-4" /> Desfazer amizade
          </button>
        </div>
      </div>
    </div>
  );
}

function StatsBlock({ s }: { s: FriendStats }) {
  const kpis = [
    { label: "TREINOS NO TOTAL", value: s.total_workouts },
    { label: "ÚLTIMOS 30 DIAS", value: s.workouts_30d },
    { label: "ÚLTIMOS 7 DIAS", value: s.workouts_7d },
    { label: "TEMPO MÉDIO", value: `${s.avg_minutes} min` },
  ];
  const maxWeek = Math.max(1, ...s.weekly.map((w) => w.count));
  const maxGroup = Math.max(1, ...s.top_groups.map((g) => g.sets));

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        {kpis.map((k) => (
          <article key={k.label} className="ft-card p-4">
            <span className="block text-[9px] font-bold uppercase tracking-[0.09em] text-zinc-500">
              {k.label}
            </span>
            <strong className="mt-1 block text-[26px] font-bold tabular-nums leading-tight">
              {k.value}
            </strong>
          </article>
        ))}
      </div>

      <p className="px-1 text-[11px] text-zinc-500">
        {s.last_workout_at
          ? `Último treino ${formatDistanceToNow(new Date(s.last_workout_at), { addSuffix: true, locale: ptBR })}`
          : "Ainda não registrou treinos"}
        {s.minutes_30d > 0 && ` · ${s.minutes_30d} min treinados em 30 dias`}
      </p>

      <section className="ft-card p-4">
        <span className="block text-[9px] font-bold uppercase tracking-[0.09em] text-zinc-500">
          FREQUÊNCIA SEMANAL · 8 SEMANAS
        </span>
        <div className="mt-3 flex h-28 items-end gap-2" role="img" aria-label="Treinos por semana">
          {s.weekly.map((w) => (
            <div
              key={w.week}
              className="flex h-full flex-1 flex-col items-center justify-end gap-1"
            >
              <span className="text-[10px] tabular-nums text-zinc-500">{w.count || ""}</span>
              <div
                className={cn(
                  "w-full rounded-[6px]",
                  w.count ? "bg-emerald-500" : "bg-white/[0.06]",
                )}
                style={{ height: `${Math.max(w.count ? 10 : 4, (w.count / maxWeek) * 78)}%` }}
              />
              <span className="text-[9px] tabular-nums text-zinc-600">
                {format(new Date(`${w.week}T00:00:00`), "dd/MM")}
              </span>
            </div>
          ))}
        </div>
      </section>

      {s.top_groups.length > 0 && (
        <section className="ft-card p-4">
          <span className="block text-[9px] font-bold uppercase tracking-[0.09em] text-zinc-500">
            GRUPOS MAIS TREINADOS · 30 DIAS
          </span>
          <ul className="mt-3 space-y-2.5">
            {s.top_groups.map((g) => (
              <li key={g.group}>
                <div className="mb-1 flex justify-between text-[12px]">
                  <span className="font-semibold">{g.group}</span>
                  <span className="tabular-nums text-zinc-500">{g.sets} séries</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${(g.sets / maxGroup) * 100}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function FriendWorkoutCard({ w }: { w: FriendWorkout }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  const importIt = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("import_workout", { p_code: w.share_code });
      if (error) throw error;
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["workouts"] }),
        qc.invalidateQueries({ queryKey: ["exercises"] }),
      ]);
      toast.success(`“${w.title}” foi para as suas fichas`);
    },
    onError: (e) => toast.error(errorMessage(e, "Não foi possível importar")),
  });

  return (
    <article className="ft-card overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex min-h-14 w-full items-center gap-3 p-3.5 text-left"
      >
        <span className="min-w-0 flex-1">
          <strong className="block truncate text-[14px] font-bold">{w.title}</strong>
          <span className="text-[11px] text-zinc-500">
            {w.exercises.length} {w.exercises.length === 1 ? "exercício" : "exercícios"}
          </span>
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-zinc-500 transition-transform",
            open && "rotate-180",
          )}
        />
      </button>

      {open && (
        <ul className="space-y-1.5 border-t border-white/[0.06] px-3.5 py-3">
          {w.exercises.map((e, i) => (
            <li key={i} className="flex items-baseline justify-between gap-3 text-[12px]">
              <span className="min-w-0 truncate">
                <span className="text-zinc-600">{String(i + 1).padStart(2, "0")} </span>
                {e.name}
                <span className="text-zinc-600"> · {e.muscle_group}</span>
              </span>
              <span className="shrink-0 tabular-nums text-zinc-500">
                {isCardioGroup(e.muscle_group)
                  ? formatDurationLabel(e.target_duration_seconds ?? 1200)
                  : `${e.target_sets ?? 3}×${e.target_reps ?? "8-12"}`}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="flex gap-2 border-t border-white/[0.06] p-3">
        {w.share_code && (
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(w.share_code ?? "");
              toast.success(`Código ${w.share_code} copiado`);
            }}
            className="inline-flex h-11 items-center gap-2 rounded-[13px] bg-zinc-800 px-3.5 text-xs font-bold tabular-nums text-zinc-200 hover:bg-zinc-700"
          >
            <Copy className="h-3.5 w-3.5" /> {w.share_code}
          </button>
        )}
        <button
          type="button"
          disabled={!w.share_code || importIt.isPending}
          onClick={() => importIt.mutate()}
          className="ft-cta flex h-11 flex-1 items-center justify-center gap-2 rounded-[13px] text-xs disabled:opacity-50"
        >
          {importIt.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Download className="h-4 w-4" />
          )}
          Importar para minha conta
        </button>
      </div>
    </article>
  );
}
