import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState, type FormEvent } from "react";
import { addDays, format, startOfWeek, subWeeks } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Dumbbell,
  Flame,
  Loader2,
  Pencil,
  Plus,
  Share2,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { ExercisePicker, ExerciseThumb } from "@/components/app/exercise-picker";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  exercisesQuery,
  profileQuery,
  workoutLogsQuery,
  workoutsQuery,
  type WorkoutWithItems,
} from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { pageHead } from "@/lib/head";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { DEFAULT_CARDIO_SECONDS, formatDurationLabel } from "@/lib/cardio-timer";
import { isCardioGroup } from "@/lib/types";

export const Route = createFileRoute("/_app/treinos")({
  head: () => pageHead("Treinos", "Suas fichas de treino de musculação."),
  component: WorkoutsPage,
});

const DAY_LABELS = ["S", "T", "Q", "Q", "S", "S", "D"];

function WorkoutsPage() {
  const { user } = useAuth();
  const userId = user?.id ?? "";
  const { data = [], isLoading } = useQuery({ ...workoutsQuery(userId), enabled: !!user });
  const { data: profile } = useQuery({ ...profileQuery(userId), enabled: !!user });

  const fourWeeksAgo = useMemo(() => startOfWeek(subWeeks(new Date(), 3), { weekStartsOn: 1 }), []);
  const { data: recentLogs = [] } = useQuery({
    ...workoutLogsQuery(userId, fourWeeksAgo.toISOString()),
    enabled: !!user,
  });

  const [editing, setEditing] = useState<WorkoutWithItems | "new" | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const todayLabel = useMemo(() => {
    const raw = format(new Date(), "EEEE, d 'de' MMMM", { locale: ptBR });
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }, []);

  const firstName = useMemo(() => {
    const full = profile?.full_name?.trim();
    if (full) return full.split(/\s+/)[0];
    if (profile?.username) return profile.username;
    return null;
  }, [profile]);

  const weeklyStats = useMemo(() => {
    const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
    const trainedDays = new Set<number>();
    let thisWeekCount = 0;

    for (const log of recentLogs) {
      const d = new Date(log.completed_at);
      if (d >= weekStart) {
        thisWeekCount += 1;
        const jsDay = d.getDay();
        const mondayIdx = jsDay === 0 ? 6 : jsDay - 1;
        trainedDays.add(mondayIdx);
      }
    }

    let activeWeeks = 0;
    for (let w = 0; w < 4; w++) {
      const wStart = addDays(weekStart, -w * 7);
      const wEnd = addDays(wStart, 7);
      const hasLog = recentLogs.some((l) => {
        const d = new Date(l.completed_at);
        return d >= wStart && d < wEnd;
      });
      if (hasLog) activeWeeks += 1;
      else if (w > 0) break;
    }

    return { trainedDays, thisWeekCount, activeWeeks };
  }, [recentLogs]);

  return (
    <div className="ft-screen">
      <PageHeader
        eyebrow={todayLabel}
        title={firstName ? `Bom treino, ${firstName}` : "Bom treino"}
        action={
          <button
            type="button"
            onClick={() => setEditing("new")}
            aria-label="Nova ficha"
            className="grid h-12 w-12 place-items-center rounded-[16px] bg-emerald-500 text-[#031a12] shadow-[0_8px_20px_rgba(16,185,129,0.22)] transition-transform active:scale-95"
          >
            <Plus className="h-5 w-5" strokeWidth={2.4} />
          </button>
        }
      />

      <div className="px-[18px] pt-1 lg:px-0">
        {/* Card de Consistência Semanal */}
        <section className="grid grid-cols-[42px_1fr] items-center gap-3 rounded-[18px] border border-emerald-400/20 bg-gradient-to-br from-emerald-500/[0.12] to-emerald-500/[0.025] p-3.5">
          <div className="grid h-[42px] w-[42px] place-items-center rounded-[14px] bg-emerald-500/15 text-emerald-400">
            <Flame className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <strong className="block text-[13px] font-bold text-foreground">
              {weeklyStats.activeWeeks > 1
                ? `${weeklyStats.activeWeeks} semanas consistentes`
                : weeklyStats.thisWeekCount > 0
                  ? "Ritmo ativo nesta semana"
                  : "Comece sua sequência"}
            </strong>
            <span className="text-[11px] text-zinc-400">
              {weeklyStats.thisWeekCount === 0
                ? "Nenhum treino concluído esta semana"
                : `Você treinou ${weeklyStats.thisWeekCount}× esta semana`}
            </span>
          </div>
          <div className="col-span-2 flex gap-1.5 pt-0.5">
            {DAY_LABELS.map((day, idx) => {
              const done = weeklyStats.trainedDays.has(idx);
              return (
                <span
                  key={idx}
                  className={cn(
                    "grid h-[27px] flex-1 place-items-center rounded-[9px] text-[10px] font-bold transition-colors",
                    done
                      ? "bg-emerald-400 text-[#052e22] shadow-[0_0_15px_rgba(52,211,153,0.2)]"
                      : "bg-white/[0.04] text-zinc-600",
                  )}
                >
                  {day}
                </span>
              );
            })}
          </div>
        </section>

        {/* Cabeçalho da Lista de Rotinas */}
        <div className="mb-3.5 mt-7 flex items-end justify-between px-0.5">
          <div>
            <p className="ft-eyebrow mb-1">SUAS ROTINAS</p>
            <h2 className="text-[19px] font-bold tracking-[-0.035em]">Pronto para hoje?</h2>
          </div>
          <button
            type="button"
            onClick={() => setEditing("new")}
            className="min-h-10 text-xs font-semibold text-emerald-400 transition-opacity hover:opacity-80"
          >
            + Nova ficha
          </button>
        </div>

        {/* Lista de Fichas */}
        <div className="space-y-3.5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 lg:space-y-0 xl:grid-cols-3">
          {isLoading && (
            <Loader2 className="mx-auto mt-10 animate-spin text-emerald-400 lg:col-span-full" />
          )}

          {!isLoading && data.length === 0 && (
            <div className="ft-card border-dashed p-8 text-center lg:col-span-full">
              <p className="text-base font-bold">Nenhuma ficha ainda</p>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                Crie sua primeira rotina personalizada ou importe pelo código na aba Perfil.
              </p>
              <Button
                className="ft-cta mt-5 h-12 rounded-[15px] px-6 text-xs"
                onClick={() => setEditing("new")}
              >
                <Plus className="h-4 w-4" /> Criar primeira ficha
              </Button>
            </div>
          )}

          {data.map((w, idx) => {
            const muscleTags = [
              ...new Set(
                w.workout_exercises
                  .map((we) => we.exercises?.muscle_group)
                  .filter((m): m is string => !!m),
              ),
            ];
            const estMinutes = Math.max(
              15,
              Math.round(
                w.workout_exercises.reduce((acc, we) => {
                  if (isCardioGroup(we.exercises?.muscle_group))
                    return acc + (we.target_duration_seconds ?? DEFAULT_CARDIO_SECONDS);
                  const sets = we.target_sets ?? 3;
                  const rest = we.rest_seconds ?? 90;
                  return acc + sets * (40 + rest);
                }, 0) / 60,
              ),
            );

            return (
              <article key={w.id} className="ft-card ft-card-glow p-[18px]">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold tabular-nums text-emerald-400">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {w.share_code && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(w.share_code ?? "");
                          toast.success(`Código ${w.share_code} copiado`);
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-white/[0.08] bg-[#18181b] px-2.5 text-[10px] font-bold tracking-[0.06em] text-zinc-400 transition-colors hover:text-emerald-400"
                        title="Copiar código de compartilhamento"
                      >
                        <Share2 className="h-3 w-3 text-emerald-400" />
                        {w.share_code}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditing(w)}
                      aria-label="Editar ficha"
                      className="grid h-11 w-11 place-items-center rounded-[12px] border border-white/[0.08] bg-[#18181b] text-zinc-400 transition-colors hover:text-foreground"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <h3 className="mb-2.5 text-[21px] font-bold leading-tight tracking-[-0.03em]">
                  {w.title}
                </h3>

                {muscleTags.length > 0 && (
                  <div className="mb-3.5 flex flex-wrap gap-1.5">
                    {muscleTags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-[7px] bg-[#1e1e22] px-2.5 py-1 text-[10px] font-medium text-zinc-400"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                {w.workout_exercises.length > 0 && (
                  <ul className="space-y-1.5 text-xs">
                    {w.workout_exercises.slice(0, 3).map((we) => (
                      <li key={we.id} className="flex items-center justify-between gap-2">
                        <span className="truncate text-zinc-300">
                          {we.exercises?.name ?? "Exercício"}
                        </span>
                        <span className="shrink-0 tabular-nums text-zinc-500">
                          {we.target_sets ?? 3}×{we.target_reps ?? "8-12"}
                        </span>
                      </li>
                    ))}
                    {w.workout_exercises.length > 3 && (
                      <li className="text-[11px] text-zinc-500">
                        +{w.workout_exercises.length - 3} exercícios na ficha
                      </li>
                    )}
                  </ul>
                )}

                <div className="mt-4 flex items-center gap-5 border-t border-white/[0.08] pt-3.5 text-[11px] text-zinc-400">
                  <span className="flex items-center gap-1.5">
                    <Dumbbell className="h-3.5 w-3.5 text-zinc-500" />
                    {w.workout_exercises.length}{" "}
                    {w.workout_exercises.length === 1 ? "exercício" : "exercícios"}
                  </span>
                  {w.workout_exercises.length > 0 && (
                    <span className="flex items-center gap-1.5 tabular-nums">
                      <Clock className="h-3.5 w-3.5 text-zinc-500" />~{estMinutes} min
                    </span>
                  )}
                </div>

                {w.workout_exercises.length === 0 ? (
                  <button
                    type="button"
                    disabled
                    className="mt-4 flex h-[50px] w-full items-center justify-center gap-2 rounded-[15px] bg-zinc-800 text-[13px] font-bold text-zinc-500"
                  >
                    Adicione exercícios para iniciar
                  </button>
                ) : (
                  <Link
                    to="/treino/$workoutId"
                    params={{ workoutId: w.id }}
                    className="ft-cta mt-4 flex h-[50px] w-full items-center justify-center gap-2 rounded-[15px] text-[13px] transition-transform active:scale-[0.985]"
                  >
                    Iniciar treino <ChevronRight className="h-4 w-4" strokeWidth={2.5} />
                  </Link>
                )}
              </article>
            );
          })}
        </div>
      </div>

      <Dialog
        open={editing !== null}
        onOpenChange={(o) => {
          if (!o) {
            setEditing(null);
            setPickerOpen(false);
          }
        }}
      >
        <DialogContent
          className={cn(
            "max-h-[90vh] max-w-[410px] grid-cols-[minmax(0,1fr)] overflow-y-auto rounded-[22px] border-white/[0.08] bg-[#121215]",
            pickerOpen && "lg:max-w-[760px]",
          )}
        >
          <DialogHeader>
            <DialogTitle className="text-lg font-bold tracking-[-0.03em]">
              {pickerOpen
                ? "Escolher exercícios"
                : editing === "new"
                  ? "Nova ficha"
                  : "Editar ficha"}
            </DialogTitle>
          </DialogHeader>
          {editing !== null && (
            <WorkoutForm
              key={editing === "new" ? "new" : editing.id}
              workout={editing === "new" ? null : editing}
              onDone={() => {
                setEditing(null);
                setPickerOpen(false);
              }}
              onPickerChange={setPickerOpen}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

interface Row {
  exercise_id: string;
  target_sets: number;
  target_reps: string;
  rest_seconds: number;
  /** minutos — só usado quando o exercício é Cardio */
  duration_min: number;
}

function WorkoutForm({
  workout,
  onDone,
  onPickerChange,
}: {
  workout: WorkoutWithItems | null;
  onDone: () => void;
  onPickerChange?: (open: boolean) => void;
}) {
  const qc = useQueryClient();
  const { data: exercises = [] } = useQuery(exercisesQuery());
  const [title, setTitle] = useState(workout?.title ?? "");
  const [description, setDescription] = useState(workout?.description ?? "");
  const [rows, setRows] = useState<Row[]>(
    workout?.workout_exercises.map((we) => ({
      exercise_id: we.exercise_id,
      target_sets: we.target_sets ?? 3,
      target_reps: we.target_reps ?? "8-12",
      rest_seconds: we.rest_seconds ?? 90,
      duration_min: Math.max(
        1,
        Math.round((we.target_duration_seconds ?? DEFAULT_CARDIO_SECONDS) / 60),
      ),
    })) ?? [],
  );

  // Seletor visual de exercícios: "add" escolhe vários de uma vez; um número troca a linha i.
  const [picker, setPicker] = useState<"add" | number | null>(null);
  const openPicker = (p: "add" | number | null) => {
    setPicker(p);
    onPickerChange?.(p !== null);
  };
  const newRow = (exercise_id: string): Row => ({
    exercise_id,
    target_sets: 3,
    target_reps: "8-12",
    rest_seconds: 90,
    duration_min: 20,
  });
  function handlePicked(ids: string[]) {
    if (picker === "add") setRows((r) => [...r, ...ids.map(newRow)]);
    else if (typeof picker === "number" && ids[0])
      setRows((r) =>
        r.map((row, idx) => (idx === picker ? { ...row, exercise_id: ids[0] ?? "" } : row)),
      );
    openPicker(null);
  }

  const update = (i: number, patch: Partial<Row>) =>
    setRows((r) => r.map((row, idx) => (idx === i ? { ...row, ...patch } : row)));
  const move = (i: number, d: number) =>
    setRows((r) => {
      const n = [...r];
      const a = n[i];
      const b = n[i + d];
      if (!a || !b) return r;
      n[i] = b;
      n[i + d] = a;
      return n;
    });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["workouts"] });

  const save = useMutation({
    mutationFn: async () => {
      const items = rows
        .filter((r) => r.exercise_id)
        .map(({ duration_min, ...r }) =>
          isCardioGroup(exercises.find((e) => e.id === r.exercise_id)?.muscle_group)
            ? {
                ...r,
                target_sets: 1,
                target_reps: "",
                rest_seconds: 0,
                target_duration_seconds: Math.round(duration_min * 60),
              }
            : { ...r, target_duration_seconds: null },
        );
      const { error } = await supabase.rpc("save_workout", {
        p_id: workout?.id ?? null,
        p_title: title.trim(),
        p_description: description.trim() || null,
        p_items: items,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await invalidate();
      toast.success("Ficha salva");
      onDone();
    },
    onError: (e) => toast.error(errorMessage(e, "Erro ao salvar")),
  });

  const duplicate = useMutation({
    mutationFn: async () => {
      if (!workout?.share_code) throw new Error("Ficha sem código");
      const { error } = await supabase.rpc("import_workout", { p_code: workout.share_code });
      if (error) throw error;
    },
    onSuccess: async () => {
      await invalidate();
      toast.success("Ficha duplicada");
      onDone();
    },
    onError: (e) => toast.error(errorMessage(e, "Erro ao duplicar")),
  });

  const remove = useMutation({
    mutationFn: async () => {
      if (!workout) return;
      const { error } = await supabase.from("workouts").delete().eq("id", workout.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await invalidate();
      toast.success("Ficha excluída");
      onDone();
    },
    onError: (e) => toast.error(errorMessage(e, "Erro ao excluir")),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }
  function confirmDelete() {
    if (confirm("Excluir esta ficha? O histórico de treinos já feitos é mantido.")) remove.mutate();
  }

  if (picker !== null)
    return (
      <ExercisePicker
        exercises={exercises}
        mode={picker === "add" ? "multi" : "single"}
        inWorkoutIds={rows.map((r) => r.exercise_id)}
        currentId={typeof picker === "number" ? rows[picker]?.exercise_id : undefined}
        onConfirm={handlePicked}
        onBack={() => openPicker(null)}
      />
    );

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="w-name" className="text-xs font-semibold text-zinc-400">
          Nome da ficha
        </Label>
        <Input
          id="w-name"
          required
          placeholder="Ex.: Upper Body A"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="h-11 rounded-[13px] border-white/[0.08] bg-[#1b1b1f]"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="w-desc" className="text-xs font-semibold text-zinc-400">
          Descrição (opcional)
        </Label>
        <Input
          id="w-desc"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="h-11 rounded-[13px] border-white/[0.08] bg-[#1b1b1f]"
        />
      </div>
      <div className="space-y-3">
        {rows.map((row, i) => (
          <div
            key={i}
            className="space-y-2.5 rounded-[16px] border border-white/[0.08] bg-[#18181b] p-3"
          >
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-1.5">
              <button
                type="button"
                onClick={() => openPicker(i)}
                aria-label="Trocar exercício"
                className="flex h-14 min-w-0 items-center gap-3 rounded-[13px] border border-white/[0.08] bg-[#121215] p-1.5 pr-3 text-left transition-colors hover:border-emerald-500/40"
              >
                <ExerciseThumb
                  exercise={exercises.find((e) => e.id === row.exercise_id)}
                  className="h-11 w-11 shrink-0 rounded-[9px]"
                />
                <span className="min-w-0">
                  <strong className="block truncate text-[13px] font-semibold">
                    {exercises.find((e) => e.id === row.exercise_id)?.name ?? "Exercício removido"}
                  </strong>
                  <span className="block truncate text-[11px] text-zinc-500">
                    {exercises.find((e) => e.id === row.exercise_id)?.muscle_group ?? "—"}
                  </span>
                </span>
              </button>
              <div className="flex shrink-0">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-11 w-9"
                  onClick={() => move(i, -1)}
                  aria-label="Subir"
                >
                  <ChevronUp className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-11 w-9"
                  onClick={() => move(i, 1)}
                  aria-label="Descer"
                >
                  <ChevronDown className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-11 w-9 text-rose-400"
                  onClick={() => setRows((r) => r.filter((_, idx) => idx !== i))}
                  aria-label="Remover"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
            {isCardioGroup(exercises.find((e) => e.id === row.exercise_id)?.muscle_group) ? (
              <label className="block space-y-1 text-[11px] font-medium text-zinc-400">
                Duração (minutos)
                <Input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={240}
                  value={row.duration_min}
                  onChange={(e) =>
                    update(i, {
                      duration_min: Math.min(240, Math.max(1, Number(e.target.value) || 1)),
                    })
                  }
                  className="h-11 rounded-[11px] border-white/[0.08] bg-[#121215] text-center tabular-nums text-foreground"
                />
                <span className="block text-[10px] text-zinc-500">
                  Cardio por tempo: cronômetro regressivo no treino (
                  {formatDurationLabel(row.duration_min * 60)}).
                </span>
              </label>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1 text-[11px] font-medium text-zinc-400">
                  Séries
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    value={row.target_sets}
                    onChange={(e) =>
                      update(i, { target_sets: Math.max(1, Number(e.target.value) || 1) })
                    }
                    className="h-11 rounded-[11px] border-white/[0.08] bg-[#121215] text-center tabular-nums text-foreground"
                  />
                </label>
                <label className="space-y-1 text-[11px] font-medium text-zinc-400">
                  Reps
                  <Input
                    inputMode="text"
                    placeholder="8-12"
                    value={row.target_reps}
                    onChange={(e) => update(i, { target_reps: e.target.value })}
                    className="h-11 rounded-[11px] border-white/[0.08] bg-[#121215] text-center tabular-nums text-foreground"
                  />
                </label>
                <label className="space-y-1 text-[11px] font-medium text-zinc-400">
                  Descanso (s)
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={row.rest_seconds}
                    onChange={(e) =>
                      update(i, { rest_seconds: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="h-11 rounded-[11px] border-white/[0.08] bg-[#121215] text-center tabular-nums text-foreground"
                  />
                </label>
              </div>
            )}
          </div>
        ))}
        <button
          type="button"
          onClick={() => openPicker("add")}
          disabled={exercises.length === 0}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-[14px] border border-dashed border-white/15 bg-transparent text-xs font-semibold text-zinc-400 transition-colors hover:border-emerald-500/40 hover:text-emerald-400 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" /> Adicionar exercícios
        </button>
        {exercises.length === 0 && (
          <p className="text-xs text-zinc-500">Cadastre exercícios na aba Exercícios primeiro.</p>
        )}
      </div>
      <Button
        type="submit"
        className="ft-cta h-12 w-full rounded-[15px] text-sm hover:bg-emerald-400"
        disabled={save.isPending}
      >
        {save.isPending && <Loader2 className="animate-spin" />} Salvar ficha
      </Button>
      {workout && (
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="secondary"
            className="h-11 rounded-[13px] bg-[#18181b]"
            onClick={() => duplicate.mutate()}
            disabled={duplicate.isPending || !workout.share_code}
          >
            <Copy className="h-4 w-4" /> Duplicar
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="h-11 rounded-[13px] text-rose-400 hover:bg-rose-500/10"
            onClick={confirmDelete}
            disabled={remove.isPending}
          >
            <Trash2 className="h-4 w-4" /> Excluir
          </Button>
        </div>
      )}
    </form>
  );
}
