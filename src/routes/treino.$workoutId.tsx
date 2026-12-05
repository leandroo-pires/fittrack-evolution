import { createFileRoute, Navigate, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  History,
  Loader2,
  Plus,
  SkipForward,
  Timer,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { ExerciseMedia } from "@/components/app/media";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { pageHead } from "@/lib/head";
import { playBeep, primeAudio } from "@/lib/alert";
import { lastSetsByExercise, sortItems } from "@/lib/queries";
import { extendRest, formatClock, remainingSeconds } from "@/lib/rest-timer";
import type { Exercise, SetLog, WorkoutExercise } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/treino/$workoutId")({
  ssr: false,
  head: () => pageHead("Treino ativo", "Sessão de treino em andamento."),
  component: ActiveWorkoutGate,
});

interface DoneSet {
  weight: number;
  reps: number;
}
interface Backup {
  startedAt: number;
  index: number;
  /** séries concluídas por workout_exercises.id */
  done: Record<string, DoneSet[]>;
  restEndsAt: number | null;
}
const storageKey = (id: string) => `fittrack:active:${id}`;
/** Backups mais velhos que isso são descartados (sessão abandonada). */
const MAX_BACKUP_AGE_MS = 12 * 60 * 60 * 1000;

function readBackup(workoutId: string): Backup | null {
  try {
    const raw = localStorage.getItem(storageKey(workoutId));
    if (!raw) return null;
    const b = JSON.parse(raw) as Backup;
    if (typeof b.startedAt !== "number" || Date.now() - b.startedAt > MAX_BACKUP_AGE_MS) {
      localStorage.removeItem(storageKey(workoutId));
      return null;
    }
    return b;
  } catch {
    return null;
  }
}

function ActiveWorkoutGate() {
  const { user, loading } = useAuth();
  if (loading)
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="animate-spin text-primary" />
      </div>
    );
  if (!user) return <Navigate to="/login" />;
  return <ActiveWorkout />;
}

function ActiveWorkout() {
  const { workoutId } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ["active-workout", workoutId],
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data: w, error: e } = await supabase
        .from("workouts")
        .select("id, title, workout_exercises(*, exercises(*))")
        .eq("id", workoutId)
        .single();
      if (e) throw e;
      const items = sortItems((w as { workout_exercises: WorkoutExercise[] }).workout_exercises);
      const last = await lastSetsByExercise(items.map((i) => i.exercise_id));
      return { title: (w as { title: string }).title, items, last };
    },
  });

  const [state, setState] = useState<Backup | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [weight, setWeight] = useState("");
  const [reps, setReps] = useState("");
  const [finishing, setFinishing] = useState(false);
  const vibrated = useRef(false);

  // Restaura a sessão do localStorage ou começa uma nova (nada vai ao banco até finalizar).
  useEffect(() => {
    setState(
      readBackup(workoutId) ?? { startedAt: Date.now(), index: 0, done: {}, restEndsAt: null },
    );
  }, [workoutId]);

  useEffect(() => {
    if (state) localStorage.setItem(storageKey(workoutId), JSON.stringify(state));
  }, [state, workoutId]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  // Mantém a tela acesa durante o treino (quando o navegador suporta).
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const request = () => {
      if ("wakeLock" in navigator)
        navigator.wakeLock
          .request("screen")
          .then((l) => {
            lock = l;
          })
          .catch(() => undefined);
    };
    request();
    const onVisible = () => {
      if (document.visibilityState === "visible") request();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release();
    };
  }, []);

  const restLeft = state?.restEndsAt ? remainingSeconds(state.restEndsAt, now) : 0;
  useEffect(() => {
    if (!state?.restEndsAt) {
      vibrated.current = false;
      return;
    }
    if (restLeft === 0 && !vibrated.current) {
      vibrated.current = true;
      navigator.vibrate?.([300, 120, 300]);
      playBeep();
      toast("Descanso finalizado — bora pra próxima série!");
      setState((s) => (s ? { ...s, restEndsAt: null } : s));
    }
  }, [restLeft, state?.restEndsAt]);

  const items = data?.items ?? [];
  const current = items[state?.index ?? 0];
  const ex: Exercise | null | undefined = current?.exercises;
  const doneSets = current ? (state?.done[current.id] ?? []) : [];
  const lastSets: SetLog[] = current ? (data?.last[current.exercise_id] ?? []) : [];
  const targetSets = current?.target_sets ?? 3;
  const restSeconds = current?.rest_seconds ?? 90;

  // Pré-preenche carga/reps com a série anterior ou com o histórico da última sessão.
  useEffect(() => {
    if (!current) return;
    const prevDone = doneSets[doneSets.length - 1];
    const prevLast = lastSets[doneSets.length] ?? lastSets[0];
    const w = prevDone?.weight ?? prevLast?.weight_kg;
    const r = prevDone?.reps ?? prevLast?.reps ?? (parseInt(current.target_reps ?? "", 10) || 10);
    setWeight(w !== undefined ? String(w) : "");
    setReps(String(r));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, doneSets.length]);

  const completeSet = useCallback(() => {
    if (!current || !state) return;
    primeAudio();
    const w = Math.min(999, Math.max(0, Number(weight.replace(",", ".")) || 0));
    const r = Math.max(0, Math.round(Number(reps) || 0));
    setState({
      ...state,
      done: { ...state.done, [current.id]: [...doneSets, { weight: w, reps: r }] },
      restEndsAt: restSeconds > 0 ? Date.now() + restSeconds * 1000 : null,
    });
  }, [current, state, weight, reps, doneSets, restSeconds]);

  async function finish() {
    if (!state || finishing) return;
    const sets = items.flatMap((it) =>
      (state.done[it.id] ?? []).map((d, i) => ({
        exercise_id: it.exercise_id,
        set_number: i + 1,
        weight_kg: d.weight,
        reps: d.reps,
      })),
    );
    if (sets.length === 0) {
      if (!confirm("Nenhuma série registrada. Sair sem salvar?")) return;
      localStorage.removeItem(storageKey(workoutId));
      void navigate({ to: "/treinos" });
      return;
    }
    setFinishing(true);
    const { error: e } = await supabase.rpc("finish_workout", {
      p_workout_id: workoutId,
      p_title: data?.title ?? "Treino",
      p_duration: Math.round((Date.now() - state.startedAt) / 1000),
      p_sets: sets,
    });
    setFinishing(false);
    if (e) {
      // mantém o backup local para tentar de novo
      toast.error("Não foi possível salvar o treino: " + e.message);
      return;
    }
    localStorage.removeItem(storageKey(workoutId));
    await qc.invalidateQueries({ queryKey: ["workout_logs"] });
    qc.removeQueries({ queryKey: ["active-workout"] });
    toast.success("Treino concluído! 💪");
    void navigate({ to: "/treinos" });
  }

  function cancel() {
    if (!confirm("Descartar este treino? As séries registradas serão perdidas.")) return;
    localStorage.removeItem(storageKey(workoutId));
    void navigate({ to: "/treinos" });
  }

  if (isLoading || !state)
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="animate-spin text-primary" />
      </div>
    );
  if (error || !current)
    return (
      <div className="p-6 text-center text-muted-foreground">Ficha não encontrada ou vazia.</div>
    );

  const totalSets = items.reduce((a, i) => a + (i.target_sets ?? 3), 0);
  const doneTotal = Object.values(state.done).reduce((a, s) => a + s.length, 0);
  const setIndex = state.index;
  const go = (d: number) =>
    setState({ ...state, index: Math.min(items.length - 1, Math.max(0, setIndex + d)) });

  return (
    <main className="mx-auto min-h-screen max-w-lg pb-44">
      <header className="sticky top-0 z-20 border-b border-border bg-background/90 px-4 py-3 backdrop-blur-md">
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
          <Button
            size="icon"
            variant="ghost"
            className="h-11 w-11"
            onClick={cancel}
            aria-label="Descartar"
          >
            <X />
          </Button>
          <div className="min-w-0 text-center">
            <p className="truncate text-xs text-muted-foreground">{data?.title}</p>
            <p className="font-display text-3xl font-bold tabular-nums text-primary">
              {formatClock((now - state.startedAt) / 1000)}
            </p>
          </div>
          <Button className="h-11 px-4" onClick={finish} disabled={finishing}>
            {finishing && <Loader2 className="animate-spin" />} Finalizar
          </Button>
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full bg-gradient-primary transition-all"
            style={{ width: `${totalSets ? Math.min(100, (doneTotal / totalSets) * 100) : 0}%` }}
          />
        </div>
      </header>

      <section className="p-4">
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <ExerciseMedia
            url={ex?.media_url ?? null}
            type={ex?.media_type ?? null}
            className="aspect-video w-full"
          />
          <div className="p-4">
            <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
              <Button
                size="icon"
                variant="ghost"
                className="h-11 w-11"
                disabled={setIndex === 0}
                onClick={() => go(-1)}
                aria-label="Anterior"
              >
                <ChevronLeft />
              </Button>
              <div className="min-w-0 text-center">
                <p className="text-xs text-muted-foreground">
                  Exercício {setIndex + 1} de {items.length} · {ex?.muscle_group}
                </p>
                <h1 className="truncate font-display text-xl font-bold">{ex?.name}</h1>
                <p className="text-sm text-muted-foreground">
                  {targetSets} séries × {current.target_reps ?? "8-12"} reps · {restSeconds}s
                  descanso
                </p>
              </div>
              <Button
                size="icon"
                variant="ghost"
                className="h-11 w-11"
                disabled={setIndex === items.length - 1}
                onClick={() => go(1)}
                aria-label="Próximo"
              >
                <ChevronRight />
              </Button>
            </div>
            {ex?.notes && (
              <p className="mt-3 rounded-lg bg-muted/50 p-2 text-sm text-muted-foreground">
                {ex.notes}
              </p>
            )}
          </div>
        </div>

        <div className="mt-4 rounded-2xl border border-border bg-card p-4">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <History className="h-4 w-4 text-primary" /> Última vez
          </p>
          {lastSets.length === 0 ? (
            <p className="mt-1 text-sm text-muted-foreground">Sem histórico para este exercício.</p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {lastSets.map((s) => (
                <span key={s.id} className="rounded-lg bg-muted px-2.5 py-1 text-sm tabular-nums">
                  {s.weight_kg}kg × {s.reps}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 space-y-2">
          {Array.from({ length: targetSets }).map((_, i) => {
            const d = doneSets[i];
            const active = i === doneSets.length;
            return (
              <div
                key={i}
                className={cn(
                  "grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-xl border p-3",
                  d
                    ? "border-primary/40 bg-primary/10"
                    : active
                      ? "border-primary bg-card"
                      : "border-border bg-card/50 opacity-60",
                )}
              >
                <span
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold",
                    d ? "bg-primary text-primary-foreground" : "bg-muted",
                  )}
                >
                  {d ? <Check className="h-4 w-4" /> : i + 1}
                </span>
                <span className="text-sm tabular-nums">
                  {d ? `${d.weight} kg × ${d.reps} reps` : active ? "Série atual" : "Pendente"}
                </span>
              </div>
            );
          })}
        </div>

        {doneSets.length < targetSets ? (
          <div className="mt-4 rounded-2xl border border-border bg-card p-4">
            <div className="grid grid-cols-2 gap-3">
              <BigInput label="Carga (kg)" value={weight} onChange={setWeight} step={2.5} decimal />
              <BigInput label="Reps" value={reps} onChange={setReps} step={1} />
            </div>
            <Button
              className="mt-4 h-14 w-full text-lg font-bold shadow-glow"
              onClick={completeSet}
            >
              <Check /> Concluir série {doneSets.length + 1}
            </Button>
          </div>
        ) : setIndex < items.length - 1 ? (
          <Button className="mt-4 h-14 w-full text-lg font-bold" onClick={() => go(1)}>
            Próximo exercício <ChevronRight />
          </Button>
        ) : (
          <Button
            className="mt-4 h-14 w-full text-lg font-bold"
            onClick={finish}
            disabled={finishing}
          >
            {finishing ? <Loader2 className="animate-spin" /> : <Check />} Finalizar treino
          </Button>
        )}
      </section>

      {state.restEndsAt && restLeft > 0 && (
        <div className="fixed inset-x-4 bottom-6 z-40 mx-auto max-w-md rounded-3xl border border-primary/40 bg-card/95 p-4 shadow-glow backdrop-blur-md">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-primary">
                <Timer className="h-3.5 w-3.5" /> Descanso
              </p>
              <p className="font-display text-5xl font-bold tabular-nums">
                {formatClock(restLeft)}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button
                variant="secondary"
                className="h-12"
                onClick={() =>
                  setState({
                    ...state,
                    restEndsAt: extendRest(state.restEndsAt ?? Date.now(), Date.now(), 15),
                  })
                }
              >
                <Plus /> 15s
              </Button>
              <Button className="h-12" onClick={() => setState({ ...state, restEndsAt: null })}>
                <SkipForward /> Pular
              </Button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function BigInput({
  label,
  value,
  onChange,
  step,
  decimal,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  step: number;
  decimal?: boolean;
}) {
  const bump = (d: number) =>
    onChange(
      String(Math.max(0, Math.round(((Number(value.replace(",", ".")) || 0) + d) * 10) / 10)),
    );
  return (
    <div>
      <p className="mb-1 text-center text-xs font-medium text-muted-foreground">{label}</p>
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1 rounded-xl bg-muted p-1">
        <button
          type="button"
          className="h-12 w-11 rounded-lg text-xl font-bold text-muted-foreground"
          onClick={() => bump(-step)}
          aria-label={`Diminuir ${label}`}
        >
          −
        </button>
        <input
          aria-label={label}
          inputMode={decimal ? "decimal" : "numeric"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-12 w-full min-w-0 bg-transparent text-center font-display text-3xl font-bold tabular-nums outline-hidden"
        />
        <button
          type="button"
          className="h-12 w-11 rounded-lg text-xl font-bold text-primary"
          onClick={() => bump(step)}
          aria-label={`Aumentar ${label}`}
        >
          +
        </button>
      </div>
    </div>
  );
}
