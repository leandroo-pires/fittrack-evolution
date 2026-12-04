import { createFileRoute, Navigate, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, History, Loader2, Plus, SkipForward, Timer, X } from "lucide-react";
import { toast } from "sonner";
import { ExerciseMedia } from "@/components/app/media";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { pageHead } from "@/lib/head";
import { extendRest, formatClock, remainingSeconds } from "@/lib/rest-timer";
import type { Exercise, SetLog, WorkoutExercise } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/treino/$workoutId")({
  ssr: false,
  head: () => pageHead("Treino ativo", "Sessão de treino em andamento."),
  component: ActiveWorkoutGate,
});

interface DoneSet { weight: number; reps: number }
interface Backup {
  logId: string | null;
  startedAt: number;
  index: number;
  done: Record<string, DoneSet[]>;
  restEndsAt: number | null;
}
const storageKey = (id: string) => `fittrack:active:${id}`;

function ActiveWorkoutGate() {
  const { user, loading } = useAuth();
  if (loading) return <div className="flex min-h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;
  if (!user) return <Navigate to="/login" />;
  return <ActiveWorkout userId={user.id} />;
}

function ActiveWorkout({ userId }: { userId: string }) {
  const { workoutId } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ["active-workout", workoutId],
    queryFn: async () => {
      const { data: w, error: e } = await supabase
        .from("workouts").select("id, name, workout_exercises(*, exercises(*))").eq("id", workoutId).single();
      if (e) throw e;
      const items = ([...((w as { workout_exercises: WorkoutExercise[] }).workout_exercises ?? [])]).sort((a, b) => a.position - b.position);
      const ids = items.map((i) => i.exercise_id);
      const last: Record<string, SetLog[]> = {};
      if (ids.length) {
        const { data: logs } = await supabase
          .from("set_logs").select("*").in("exercise_id", ids).order("created_at", { ascending: false }).limit(300);
        for (const s of (logs ?? []) as SetLog[]) {
          const bucket = last[s.exercise_id];
          if (!bucket) last[s.exercise_id] = [s];
          else if (bucket[0]?.workout_log_id === s.workout_log_id) bucket.push(s);
        }
        for (const k of Object.keys(last)) last[k]?.sort((a, b) => a.set_number - b.set_number);
      }
      return { name: (w as { name: string }).name, items, last };
    },
  });

  const [state, setState] = useState<Backup | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [weight, setWeight] = useState("");
  const [reps, setReps] = useState("");
  const [saving, setSaving] = useState(false);
  const vibrated = useRef(false);

  // Restore or start a session (backed up in localStorage)
  useEffect(() => {
    const raw = localStorage.getItem(storageKey(workoutId));
    if (raw) {
      try { setState(JSON.parse(raw) as Backup); return; } catch { /* ignore */ }
    }
    const fresh: Backup = { logId: null, startedAt: Date.now(), index: 0, done: {}, restEndsAt: null };
    setState(fresh);
    void supabase.from("workout_logs")
      .insert({ user_id: userId, workout_id: workoutId, started_at: new Date(fresh.startedAt).toISOString() })
      .select("id").single()
      .then(({ data: row, error: e }) => {
        if (e) toast.error("Não foi possível registrar a sessão: " + e.message);
        else setState((s) => (s ? { ...s, logId: (row as { id: string }).id } : s));
      });
  }, [workoutId, userId]);

  useEffect(() => {
    if (state) localStorage.setItem(storageKey(workoutId), JSON.stringify(state));
  }, [state, workoutId]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  const restLeft = state?.restEndsAt ? remainingSeconds(state.restEndsAt, now) : 0;
  useEffect(() => {
    if (!state?.restEndsAt) { vibrated.current = false; return; }
    if (restLeft === 0 && !vibrated.current) {
      vibrated.current = true;
      navigator.vibrate?.([300, 120, 300]);
      toast("Descanso finalizado — bora pra próxima série!");
      setState((s) => (s ? { ...s, restEndsAt: null } : s));
    }
  }, [restLeft, state?.restEndsAt]);

  const items = data?.items ?? [];
  const current = items[state?.index ?? 0];
  const ex: Exercise | null | undefined = current?.exercises;
  const doneSets = current ? state?.done[current.id] ?? [] : [];
  const lastSets = current ? data?.last[current.exercise_id] ?? [] : [];

  // Prefill inputs from history / previous set
  useEffect(() => {
    if (!current) return;
    const prev = doneSets[doneSets.length - 1] ?? lastSets[doneSets.length] ?? lastSets[0];
    setWeight(prev ? String("weight" in prev ? prev.weight : prev.weight_kg) : "");
    setReps(prev ? String(prev.reps) : String(current.reps));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, doneSets.length]);

  const completeSet = useCallback(async () => {
    if (!current || !state) return;
    const w = Number(weight.replace(",", ".")) || 0;
    const r = Number(reps) || 0;
    setSaving(true);
    if (state.logId) {
      const { error: e } = await supabase.from("set_logs").insert({
        workout_log_id: state.logId, exercise_id: current.exercise_id, set_number: doneSets.length + 1, weight_kg: w, reps: r,
      });
      if (e) toast.error("Série não salva: " + e.message);
    }
    setSaving(false);
    const newDone = [...doneSets, { weight: w, reps: r }];
    setState({
      ...state,
      done: { ...state.done, [current.id]: newDone },
      restEndsAt: current.rest_seconds > 0 ? Date.now() + current.rest_seconds * 1000 : null,
    });
  }, [current, state, weight, reps, doneSets]);

  async function finish() {
    if (!state) return;
    if (state.logId) {
      await supabase.from("workout_logs").update({
        finished_at: new Date().toISOString(),
        duration_seconds: Math.round((Date.now() - state.startedAt) / 1000),
      }).eq("id", state.logId);
    }
    localStorage.removeItem(storageKey(workoutId));
    await qc.invalidateQueries({ queryKey: ["active-workout", workoutId] });
    toast.success("Treino concluído! 💪");
    void navigate({ to: "/treinos" });
  }

  function cancel() {
    if (!confirm("Descartar este treino?")) return;
    if (state?.logId) void supabase.from("workout_logs").delete().eq("id", state.logId);
    localStorage.removeItem(storageKey(workoutId));
    void navigate({ to: "/treinos" });
  }

  if (isLoading || !state) return <div className="flex min-h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;
  if (error || !current) return <div className="p-6 text-center text-muted-foreground">Ficha não encontrada ou vazia.</div>;

  const totalSets = items.reduce((a, i) => a + i.sets, 0);
  const doneTotal = Object.values(state.done).reduce((a, s) => a + s.length, 0);
  const setIndex = state.index;
  const go = (d: number) => setState({ ...state, index: Math.min(items.length - 1, Math.max(0, setIndex + d)) });

  return (
    <main className="mx-auto min-h-screen max-w-lg pb-40">
      <header className="sticky top-0 z-20 border-b border-border bg-background/90 px-4 py-3 backdrop-blur-md">
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
          <Button size="icon" variant="ghost" onClick={cancel} aria-label="Descartar"><X /></Button>
          <div className="min-w-0 text-center">
            <p className="truncate text-xs text-muted-foreground">{data?.name}</p>
            <p className="font-display text-3xl font-bold tabular-nums text-primary">{formatClock((now - state.startedAt) / 1000)}</p>
          </div>
          <Button size="sm" onClick={finish}>Finalizar</Button>
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-muted">
          <div className="h-full bg-gradient-primary transition-all" style={{ width: `${totalSets ? (doneTotal / totalSets) * 100 : 0}%` }} />
        </div>
      </header>

      <section className="p-4">
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <ExerciseMedia url={ex?.media_url ?? null} type={ex?.media_type ?? null} className="aspect-video w-full" />
          <div className="p-4">
            <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
              <Button size="icon" variant="ghost" disabled={setIndex === 0} onClick={() => go(-1)} aria-label="Anterior"><ChevronLeft /></Button>
              <div className="min-w-0 text-center">
                <p className="text-xs text-muted-foreground">Exercício {setIndex + 1} de {items.length} · {ex?.muscle_group}</p>
                <h1 className="truncate font-display text-xl font-bold">{ex?.name}</h1>
                <p className="text-sm text-muted-foreground">{current.sets} séries × {current.reps} reps · {current.rest_seconds}s descanso</p>
              </div>
              <Button size="icon" variant="ghost" disabled={setIndex === items.length - 1} onClick={() => go(1)} aria-label="Próximo"><ChevronRight /></Button>
            </div>
            {ex?.notes && <p className="mt-3 rounded-lg bg-muted/50 p-2 text-sm text-muted-foreground">{ex.notes}</p>}
          </div>
        </div>

        <div className="mt-4 rounded-2xl border border-border bg-card p-4">
          <p className="flex items-center gap-2 text-sm font-semibold"><History className="h-4 w-4 text-primary" /> Última vez</p>
          {lastSets.length === 0 ? (
            <p className="mt-1 text-sm text-muted-foreground">Sem histórico para este exercício.</p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {lastSets.map((s) => (
                <span key={s.id} className="rounded-lg bg-muted px-2.5 py-1 text-sm tabular-nums">{s.weight_kg}kg × {s.reps}</span>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 space-y-2">
          {Array.from({ length: current.sets }).map((_, i) => {
            const d = doneSets[i];
            const active = i === doneSets.length;
            return (
              <div key={i} className={cn("grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-xl border p-3",
                d ? "border-primary/40 bg-primary/10" : active ? "border-primary bg-card" : "border-border bg-card/50 opacity-60")}>
                <span className={cn("flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold",
                  d ? "bg-primary text-primary-foreground" : "bg-muted")}>{d ? <Check className="h-4 w-4" /> : i + 1}</span>
                <span className="text-sm tabular-nums">{d ? `${d.weight} kg × ${d.reps} reps` : active ? "Série atual" : "Pendente"}</span>
              </div>
            );
          })}
        </div>

        {doneSets.length < current.sets ? (
          <div className="mt-4 rounded-2xl border border-border bg-card p-4">
            <div className="grid grid-cols-2 gap-3">
              <BigInput label="Carga (kg)" value={weight} onChange={setWeight} step={2.5} decimal />
              <BigInput label="Reps" value={reps} onChange={setReps} step={1} />
            </div>
            <Button className="mt-4 h-14 w-full text-lg font-bold shadow-glow" onClick={completeSet} disabled={saving}>
              {saving ? <Loader2 className="animate-spin" /> : <Check />} Concluir série {doneSets.length + 1}
            </Button>
          </div>
        ) : setIndex < items.length - 1 ? (
          <Button className="mt-4 h-14 w-full text-lg font-bold" onClick={() => go(1)}>Próximo exercício <ChevronRight /></Button>
        ) : (
          <Button className="mt-4 h-14 w-full text-lg font-bold" onClick={finish}>Finalizar treino <Check /></Button>
        )}
      </section>

      {state.restEndsAt && restLeft > 0 && (
        <div className="fixed inset-x-4 bottom-6 z-40 mx-auto max-w-md rounded-3xl border border-primary/40 bg-card/95 p-4 shadow-glow backdrop-blur-md">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-primary"><Timer className="h-3.5 w-3.5" /> Descanso</p>
              <p className="font-display text-5xl font-bold tabular-nums">{formatClock(restLeft)}</p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button variant="secondary" className="h-12" onClick={() => setState({ ...state, restEndsAt: extendRest(state.restEndsAt ?? Date.now(), Date.now(), 15) })}>
                <Plus /> 15s
              </Button>
              <Button className="h-12" onClick={() => setState({ ...state, restEndsAt: null })}><SkipForward /> Pular</Button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function BigInput({ label, value, onChange, step, decimal }: { label: string; value: string; onChange: (v: string) => void; step: number; decimal?: boolean }) {
  const bump = (d: number) => onChange(String(Math.max(0, Math.round(((Number(value.replace(",", ".")) || 0) + d) * 10) / 10)));
  return (
    <div>
      <p className="mb-1 text-center text-xs font-medium text-muted-foreground">{label}</p>
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1 rounded-xl bg-muted p-1">
        <button type="button" className="h-12 w-10 rounded-lg text-xl font-bold text-muted-foreground" onClick={() => bump(-step)} aria-label={`Diminuir ${label}`}>−</button>
        <input
          aria-label={label}
          inputMode={decimal ? "decimal" : "numeric"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-12 w-full min-w-0 bg-transparent text-center font-display text-3xl font-bold tabular-nums outline-hidden"
        />
        <button type="button" className="h-12 w-10 rounded-lg text-xl font-bold text-primary" onClick={() => bump(step)} aria-label={`Aumentar ${label}`}>+</button>
      </div>
    </div>
  );
}
