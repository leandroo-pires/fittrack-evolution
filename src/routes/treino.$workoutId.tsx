import { createFileRoute, Navigate, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  Pause,
  Play,
  Plus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { ExerciseMedia, MediaViewer } from "@/components/app/media";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { pageHead } from "@/lib/head";
import { playBeep, primeAudio } from "@/lib/alert";
import { lastSetsByExercise, sortItems } from "@/lib/queries";
import { extendRest, formatClock, remainingSeconds } from "@/lib/rest-timer";
import {
  DEFAULT_CARDIO_SECONDS,
  addCardioTime,
  cardioElapsedSeconds,
  cardioRemainingSeconds,
  formatDurationLabel,
  isCardioRunning,
  isCardioStarted,
  newCardioTimer,
  pauseCardio,
  startCardio,
  type CardioTimer,
} from "@/lib/cardio-timer";
import { isCardioGroup, type Exercise, type SetLog, type WorkoutExercise } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  closeWorkoutNotification,
  notificationPermission,
  notificationsSupported,
  requestNotificationPermission,
  showWorkoutNotification,
} from "@/lib/workout-notification";

export const Route = createFileRoute("/treino/$workoutId")({
  ssr: false,
  head: () => pageHead("Treino ativo", "Sessão de treino em andamento."),
  component: ActiveWorkoutGate,
});

interface DoneSet {
  weight: number;
  reps: number;
  /** só cardio: tempo realizado em segundos */
  duration?: number;
}
interface Backup {
  startedAt: number;
  index: number;
  /** séries concluídas por workout_exercises.id */
  done: Record<string, DoneSet[]>;
  /** séries extras adicionadas pelo usuário por workout_exercises.id */
  extraSets?: Record<string, number>;
  /** cronômetros de cardio por workout_exercises.id */
  cardio?: Record<string, CardioTimer>;
  restEndsAt: number | null;
  /** treino pausado desde (ms epoch); null/undefined = rodando */
  pausedAt?: number | null;
  /** total de tempo já pausado (ms), descontado do cronômetro do treino */
  pausedMs?: number;
  /** cardios que estavam rodando ao pausar (voltam ao retomar) */
  pausedCardio?: string[];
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
      <div className="flex min-h-svh items-center justify-center bg-background">
        <Loader2 className="animate-spin text-emerald-400" />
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
      readBackup(workoutId) ?? {
        startedAt: Date.now(),
        index: 0,
        done: {},
        extraSets: {},
        restEndsAt: null,
      },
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

  // Com o treino pausado o relógio "congela" em pausedAt.
  const activeNow = state?.pausedAt ?? now;
  const elapsedSeconds = state ? (activeNow - state.startedAt - (state.pausedMs ?? 0)) / 1000 : 0;
  const restLeft = state?.restEndsAt ? remainingSeconds(state.restEndsAt, activeNow) : 0;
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
  const baseSets = current?.target_sets ?? 3;
  const extraCount = current ? (state?.extraSets?.[current.id] ?? 0) : 0;
  const targetSets = Math.max(baseSets + extraCount, doneSets.length);
  const restSeconds = current?.rest_seconds ?? 90;
  const isCardio = isCardioGroup(ex?.muscle_group);
  const cardioTotal = current?.target_duration_seconds ?? DEFAULT_CARDIO_SECONDS;
  const cardioTimer: CardioTimer =
    (current && state?.cardio?.[current.id]) || newCardioTimer(cardioTotal);
  const cardioLeft = cardioRemainingSeconds(cardioTimer, now);
  const cardioRunning = isCardioRunning(cardioTimer);
  const cardioDone = isCardio ? doneSets[0] : undefined;
  const cardioFinished = useRef<string | null>(null);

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

  const setCardioTimer = useCallback(
    (id: string, t: CardioTimer | null) =>
      setState((s) => {
        if (!s) return s;
        const cardio = { ...(s.cardio ?? {}) };
        if (t) cardio[id] = t;
        else delete cardio[id];
        return { ...s, cardio };
      }),
    [],
  );

  /** Registra o cardio como feito com o tempo realizado (mín. 1 s). */
  const finishCardio = useCallback((id: string, seconds: number) => {
    const duration = Math.max(1, Math.round(seconds));
    setState((s) => {
      if (!s) return s;
      const cardio = { ...(s.cardio ?? {}) };
      delete cardio[id];
      return {
        ...s,
        cardio,
        done: { ...s.done, [id]: [{ weight: 0, reps: 0, duration }] },
      };
    });
  }, []);

  // Fim automático do cardio: vibra, apita e registra o tempo-alvo.
  useEffect(() => {
    if (!current || !isCardio || !cardioRunning || cardioDone) return;
    if (cardioLeft > 0 || cardioFinished.current === current.id) return;
    cardioFinished.current = current.id;
    navigator.vibrate?.([300, 120, 300, 120, 300]);
    playBeep();
    toast("Cardio concluído! 🔥");
    finishCardio(current.id, cardioTimer.total);
  }, [current, isCardio, cardioRunning, cardioDone, cardioLeft, cardioTimer.total, finishCardio]);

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

  function addExtraSet() {
    if (!current || !state) return;
    setState({
      ...state,
      extraSets: {
        ...(state.extraSets ?? {}),
        [current.id]: (state.extraSets?.[current.id] ?? 0) + 1,
      },
    });
  }

  function undoLastSet() {
    if (!current || !state || doneSets.length === 0) return;
    if (isCardio) cardioFinished.current = null;
    setState({
      ...state,
      done: { ...state.done, [current.id]: doneSets.slice(0, -1) },
    });
  }

  async function finish() {
    if (!state || finishing) return;
    const sets = items.flatMap((it) => {
      const done = [...(state.done[it.id] ?? [])];
      // Cardio em andamento ao finalizar: registra o tempo já feito em vez de perder.
      const timer = state.cardio?.[it.id];
      if (
        isCardioGroup(it.exercises?.muscle_group) &&
        done.length === 0 &&
        timer &&
        cardioElapsedSeconds(timer, Date.now()) >= 1
      ) {
        done.push({ weight: 0, reps: 0, duration: cardioElapsedSeconds(timer, Date.now()) });
      }
      return done.map((d, i) => ({
        exercise_id: it.exercise_id,
        set_number: i + 1,
        weight_kg: d.weight,
        reps: d.reps,
        duration_seconds: d.duration ?? null,
      }));
    });
    if (sets.length === 0) {
      if (!confirm("Nenhuma série registrada. Sair sem salvar?")) return;
      localStorage.removeItem(storageKey(workoutId));
      void closeWorkoutNotification();
      void navigate({ to: "/treinos" });
      return;
    }
    setFinishing(true);
    const { error: e } = await supabase.rpc("finish_workout", {
      p_workout_id: workoutId,
      p_title: data?.title ?? "Treino",
      p_duration: Math.round(
        ((state.pausedAt ?? Date.now()) - state.startedAt - (state.pausedMs ?? 0)) / 1000,
      ),
      p_sets: sets,
    });
    setFinishing(false);
    if (e) {
      toast.error("Não foi possível salvar o treino: " + e.message);
      return;
    }
    localStorage.removeItem(storageKey(workoutId));
    void closeWorkoutNotification();
    await qc.invalidateQueries({ queryKey: ["workout_logs"] });
    qc.removeQueries({ queryKey: ["active-workout"] });
    toast.success("Treino concluído! 💪");
    void navigate({ to: "/treinos" });
  }

  // ---- Pausar / retomar o treino e somar descanso (app e botões da notificação) ----
  const pauseWorkout = useCallback(() => {
    setState((s) => {
      if (!s || s.pausedAt) return s;
      const t = Date.now();
      const cardio = { ...(s.cardio ?? {}) };
      const pausedCardio: string[] = [];
      for (const [id, timer] of Object.entries(cardio)) {
        if (isCardioRunning(timer)) {
          cardio[id] = pauseCardio(timer, t);
          pausedCardio.push(id);
        }
      }
      return { ...s, pausedAt: t, cardio, pausedCardio };
    });
  }, []);

  const resumeWorkout = useCallback(() => {
    setState((s) => {
      if (!s || !s.pausedAt) return s;
      const t = Date.now();
      const gap = t - s.pausedAt;
      const cardio = { ...(s.cardio ?? {}) };
      for (const id of s.pausedCardio ?? []) {
        const timer = cardio[id];
        if (timer) cardio[id] = startCardio(timer, t);
      }
      return {
        ...s,
        pausedAt: null,
        pausedMs: (s.pausedMs ?? 0) + gap,
        restEndsAt: s.restEndsAt ? s.restEndsAt + gap : null,
        cardio,
        pausedCardio: [],
      };
    });
  }, []);

  const addRest = useCallback((seconds: number) => {
    setState((s) =>
      s && s.restEndsAt
        ? { ...s, restEndsAt: extendRest(s.restEndsAt, s.pausedAt ?? Date.now(), seconds) }
        : s,
    );
  }, []);

  // Ações vindas da notificação (service worker) ou de ?ft-action= ao abrir o app por ela.
  const actionsRef = useRef({ pauseWorkout, resumeWorkout, addRest });
  useEffect(() => {
    actionsRef.current = { pauseWorkout, resumeWorkout, addRest };
  });
  const runAction = useCallback((action: string) => {
    const a = actionsRef.current;
    if (action === "pause") a.pauseWorkout();
    else if (action === "resume") a.resumeWorkout();
    else if (action === "add-rest") a.addRest(15);
  }, []);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (e: MessageEvent) => {
      const d = e.data as { type?: string; action?: string; workoutId?: string } | null;
      if (d?.type === "ft-workout-action" && d.workoutId === workoutId && d.action)
        runAction(d.action);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [workoutId, runAction]);
  const paramHandled = useRef(false);
  useEffect(() => {
    if (!state || paramHandled.current) return;
    paramHandled.current = true;
    const url = new URL(window.location.href);
    const action = url.searchParams.get("ft-action");
    if (!action) return;
    url.searchParams.delete("ft-action");
    window.history.replaceState(null, "", url.toString());
    runAction(action);
  }, [state, runAction]);

  // ---- HUD na barra de notificações ----
  const [notifPerm, setNotifPerm] = useState(notificationPermission);
  const [notifDismissed, setNotifDismissed] = useState(
    () =>
      typeof localStorage !== "undefined" &&
      localStorage.getItem("fittrack:notif-dismissed") === "1",
  );
  const resting = !!state?.restEndsAt && restLeft > 0;
  const notifKey = [
    state?.index,
    state ? Object.values(state.done).reduce((a, d) => a + d.length, 0) : 0,
    state?.pausedAt ? 1 : 0,
    resting ? state?.restEndsAt : 0,
    isCardio && cardioRunning ? `${cardioTimer.startedAt}-${cardioTimer.total}` : 0,
  ].join("|");
  useEffect(() => {
    if (!state || !current || !data || notifPerm !== "granted") return;
    const total = data.items.reduce(
      (a, i) =>
        a +
        (isCardioGroup(i.exercises?.muscle_group)
          ? 1
          : (i.target_sets ?? 3) + (state.extraSets?.[i.id] ?? 0)),
      0,
    );
    const done = Object.values(state.done).reduce((a, d) => a + d.length, 0);
    const mode = state.pausedAt
      ? "paused"
      : resting
        ? "resting"
        : isCardio && cardioRunning
          ? "cardio"
          : "working";
    void showWorkoutNotification({
      workoutId,
      workoutTitle: data.title,
      exerciseName: ex?.name ?? "Exercício",
      setLabel: isCardio
        ? "Cardio"
        : `Série ${Math.min(doneSets.length + 1, targetSets)} de ${targetSets}`,
      doneSets: done,
      totalSets: total,
      mode,
      untilTs:
        mode === "resting"
          ? state.restEndsAt
          : mode === "cardio"
            ? Date.now() + cardioLeft * 1000
            : null,
    });
    // O texto usa horários absolutos: só reenvia quando algo relevante muda (notifKey).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notifKey, notifPerm]);

  async function enableNotifications() {
    const perm = await requestNotificationPermission();
    setNotifPerm(perm);
    if (perm === "denied") toast("Notificações bloqueadas no navegador");
  }
  function dismissNotifPrompt() {
    localStorage.setItem("fittrack:notif-dismissed", "1");
    setNotifDismissed(true);
  }

  function cancel() {
    if (!confirm("Descartar este treino? As séries registradas serão perdidas.")) return;
    localStorage.removeItem(storageKey(workoutId));
    void closeWorkoutNotification();
    void navigate({ to: "/treinos" });
  }

  if (isLoading || !state)
    return (
      <div className="flex min-h-svh items-center justify-center bg-background">
        <Loader2 className="animate-spin text-emerald-400" />
      </div>
    );
  if (error || !current)
    return (
      <div className="p-6 text-center text-muted-foreground">Ficha não encontrada ou vazia.</div>
    );

  const totalSets = items.reduce(
    (a, i) =>
      a +
      (isCardioGroup(i.exercises?.muscle_group)
        ? 1
        : (i.target_sets ?? 3) + (state.extraSets?.[i.id] ?? 0)),
    0,
  );
  const doneTotal = Object.values(state.done).reduce((a, s) => a + s.length, 0);
  const progressPct = totalSets ? Math.min(100, Math.round((doneTotal / totalSets) * 100)) : 0;
  const setIndex = state.index;
  const nextItem = items[setIndex + 1];
  const go = (d: number) =>
    setState({ ...state, index: Math.min(items.length - 1, Math.max(0, setIndex + d)) });

  const bumpWeight = (d: number) =>
    setWeight(
      String(Math.max(0, Math.round(((Number(weight.replace(",", ".")) || 0) + d) * 10) / 10)),
    );
  const bumpReps = (d: number) => setReps(String(Math.max(0, Math.round((Number(reps) || 0) + d))));

  return (
    <main className="relative mx-auto min-h-svh w-full max-w-[430px] overflow-x-hidden bg-background pb-32 min-[500px]:shadow-[0_0_80px_rgba(0,0,0,0.85)] lg:max-w-[760px] lg:overflow-visible">
      {/* Cabeçalho Sticky da Sessão */}
      <header className="sticky top-0 z-20 grid h-[78px] grid-cols-[48px_1fr_auto] items-center gap-2 border-b border-white/[0.08] bg-[#09090b]/90 px-4 backdrop-blur-xl">
        <button
          type="button"
          onClick={cancel}
          aria-label="Descartar treino"
          className="grid h-12 w-12 place-items-center rounded-[16px] border border-white/[0.08] bg-transparent text-zinc-300 transition-colors hover:bg-white/[0.04]"
        >
          <X className="h-5 w-5" />
        </button>
        <div className="min-w-0 text-center">
          <span className="block truncate text-[9px] font-bold uppercase tracking-[0.14em] text-zinc-500">
            {data?.title}
          </span>
          <strong
            className={cn(
              "text-[20px] font-bold tracking-[0.03em] tabular-nums",
              state.pausedAt ? "text-amber-400" : "text-foreground",
            )}
          >
            {formatClock(elapsedSeconds)}
          </strong>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={state.pausedAt ? resumeWorkout : pauseWorkout}
            aria-label={state.pausedAt ? "Retomar treino" : "Pausar treino"}
            aria-pressed={!!state.pausedAt}
            className={cn(
              "grid h-12 w-12 place-items-center rounded-[16px] border transition-colors",
              state.pausedAt
                ? "border-amber-400/40 bg-amber-400/15 text-amber-300"
                : "border-white/[0.08] bg-transparent text-zinc-300 hover:bg-white/[0.04]",
            )}
          >
            {state.pausedAt ? <Play className="h-5 w-5" /> : <Pause className="h-5 w-5" />}
          </button>
          <button
            type="button"
            onClick={finish}
            disabled={finishing}
            className="inline-flex h-[43px] items-center justify-center gap-1.5 rounded-[13px] border border-rose-500/25 bg-rose-500/[0.09] px-3.5 text-xs font-bold text-rose-400 transition-colors hover:bg-rose-500/15"
          >
            {finishing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Finalizar
          </button>
        </div>
      </header>

      {/* Convite para ativar a barra de notificações do treino */}
      {notificationsSupported() && notifPerm === "default" && !notifDismissed && (
        <div className="mx-4 mt-4 flex items-center gap-3 rounded-[16px] border border-white/[0.08] bg-[#121215] p-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] bg-emerald-500/15 text-emerald-400">
            <Bell className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <strong className="block text-[12.5px] font-bold">
              Treino na barra de notificações
            </strong>
            <span className="block text-[11px] leading-snug text-zinc-500">
              Veja a série atual e pause ou some descanso sem abrir o app.
            </span>
          </span>
          <button
            type="button"
            onClick={() => void enableNotifications()}
            className="h-11 shrink-0 rounded-[13px] bg-emerald-500/15 px-3.5 text-xs font-bold text-emerald-400 hover:bg-emerald-500/25"
          >
            Ativar
          </button>
          <button
            type="button"
            onClick={dismissNotifPrompt}
            aria-label="Agora não"
            className="grid h-11 w-9 shrink-0 place-items-center text-zinc-500 hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div
        className={cn(
          "px-4 pb-8 pt-5 transition-opacity",
          state.pausedAt && "pointer-events-none opacity-40",
        )}
        aria-hidden={state.pausedAt ? true : undefined}
      >
        {/* Progresso do Exercício */}
        <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.1em] text-zinc-500">
          <span>
            EXERCÍCIO {setIndex + 1} DE {items.length}
          </span>
          <strong className="tabular-nums text-emerald-400">{progressPct}%</strong>
        </div>
        <div className="mb-4 mt-2 h-[3px] overflow-hidden rounded-full bg-[#202024]">
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Card Principal do Exercício */}
        <article className="overflow-hidden rounded-[22px] border border-white/[0.08] bg-[#121215]">
          <div className="flex min-h-[170px] w-full items-center justify-center overflow-hidden bg-[#0c0c0e]">
            <ExerciseMedia
              url={ex?.media_url ?? null}
              type={ex?.media_type ?? null}
              natural
              className="max-h-[44svh]"
            />
          </div>
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] py-0.5 pl-4 pr-1.5">
            <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-zinc-400">
              {isCardio ? "DEMONSTRAÇÃO · CARDIO" : `DEMONSTRAÇÃO · ${restSeconds}S DESCANSO`}
            </span>
            <MediaViewer
              url={ex?.media_url ?? null}
              type={ex?.media_type ?? null}
              name={ex?.name ?? "Exercício"}
            />
          </div>

          <div className="p-4 pt-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="ft-eyebrow mb-1.5 text-emerald-400">
                  {ex?.muscle_group ?? "EXERCÍCIO"} ·{" "}
                  {isCardio
                    ? `META ${formatDurationLabel(cardioTotal).toUpperCase()}`
                    : `META ${current.target_reps ?? "8-12"} REPS`}
                </p>
                <h1 className="text-[22px] font-bold leading-tight tracking-[-0.03em]">
                  {ex?.name}
                </h1>
              </div>
              {setIndex > 0 && (
                <button
                  type="button"
                  onClick={() => go(-1)}
                  aria-label="Exercício anterior"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-[13px] border border-white/[0.08] bg-[#18181b] text-zinc-400 hover:text-foreground"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              )}
            </div>

            {ex?.notes && (
              <p className="mt-2.5 rounded-[11px] bg-[#1a1a1e] px-3 py-2 text-xs leading-relaxed text-zinc-400">
                {ex.notes}
              </p>
            )}

            {/* Pill Última Vez */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-[10px] bg-[#1d1d21] px-2.5 py-2 text-[11px] text-zinc-400">
              <Clock className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>Última vez:</span>
              {lastSets.length === 0 ? (
                <strong className="font-semibold text-zinc-300">Primeiro registro</strong>
              ) : (
                <strong className="font-bold tabular-nums text-zinc-200">
                  {lastSets
                    .map((s) =>
                      s.duration_seconds
                        ? formatDurationLabel(s.duration_seconds)
                        : `${s.weight_kg}kg × ${s.reps}`,
                    )
                    .join(" · ")}
                </strong>
              )}
            </div>

            {isCardio ? (
              <div className="mt-5">
                {cardioDone ? (
                  <div className="flex items-center justify-between rounded-[16px] border border-emerald-400/30 bg-emerald-500/10 p-4">
                    <div>
                      <span className="block text-[9px] font-bold uppercase tracking-[0.12em] text-emerald-400">
                        CARDIO CONCLUÍDO
                      </span>
                      <strong className="text-[28px] font-bold tabular-nums leading-tight">
                        {formatClock(cardioDone.duration ?? 0)}
                      </strong>
                    </div>
                    <button
                      type="button"
                      onClick={undoLastSet}
                      title="Toque para desfazer"
                      aria-label="Desfazer cardio concluído"
                      className="grid h-[46px] w-[46px] place-items-center rounded-[13px] bg-emerald-400 text-[#052e22] transition-transform active:scale-95"
                    >
                      <Check className="h-5 w-5" strokeWidth={2.6} />
                    </button>
                  </div>
                ) : (
                  <div className="rounded-[18px] border border-white/[0.08] bg-[#17171a] p-4">
                    <div className="text-center">
                      <span className="block text-[9px] font-bold uppercase tracking-[0.12em] text-zinc-500">
                        {cardioRunning
                          ? "EM ANDAMENTO"
                          : isCardioStarted(cardioTimer, now)
                            ? "PAUSADO"
                            : "TEMPO DO CARDIO"}
                      </span>
                      <strong
                        className="block text-[56px] font-bold leading-none tracking-[-0.04em] tabular-nums text-foreground"
                        aria-live="off"
                      >
                        {formatClock(cardioLeft)}
                      </strong>
                    </div>
                    <div className="mb-4 mt-4 h-[3px] overflow-hidden rounded-full bg-[#202024]">
                      <div
                        className="h-full bg-emerald-500 transition-all duration-300"
                        style={{
                          width: `${Math.min(100, Math.round((cardioElapsedSeconds(cardioTimer, now) / cardioTimer.total) * 100))}%`,
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        primeAudio();
                        cardioFinished.current = null;
                        setCardioTimer(
                          current.id,
                          cardioRunning
                            ? pauseCardio(cardioTimer, Date.now())
                            : startCardio(cardioTimer, Date.now()),
                        );
                      }}
                      className="ft-cta flex h-14 w-full items-center justify-center gap-2 rounded-[16px] text-sm transition-transform active:scale-[0.985]"
                    >
                      {cardioRunning ? (
                        <>
                          <Pause className="h-4 w-4" /> Pausar
                        </>
                      ) : (
                        <>
                          <Play className="h-4 w-4" />{" "}
                          {isCardioStarted(cardioTimer, now) ? "Retomar" : "Iniciar cardio"}
                        </>
                      )}
                    </button>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setCardioTimer(current.id, addCardioTime(cardioTimer, 60))}
                        className="h-12 rounded-[14px] bg-emerald-500/15 text-xs font-bold text-emerald-400 transition-colors hover:bg-emerald-500/25"
                      >
                        +1 min
                      </button>
                      <button
                        type="button"
                        disabled={!isCardioStarted(cardioTimer, now)}
                        onClick={() =>
                          finishCardio(current.id, cardioElapsedSeconds(cardioTimer, Date.now()))
                        }
                        className="h-12 rounded-[14px] bg-zinc-800 text-xs font-bold text-zinc-200 transition-colors hover:bg-zinc-700 disabled:opacity-40"
                      >
                        Concluir agora
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* Cabeçalho da Tabela de Séries */}
                <div className="mt-5 grid grid-cols-[35px_1fr_1fr_46px] items-center gap-2 px-1 pb-2 text-center text-[9px] font-bold uppercase tracking-[0.08em] text-zinc-600">
                  <span>SÉRIE</span>
                  <span>KG</span>
                  <span>REPS</span>
                  <span>FEITO</span>
                </div>

                {/* Linhas de Séries */}
                <div className="space-y-2">
                  {Array.from({ length: targetSets }).map((_, i) => {
                    const done = doneSets[i];
                    const isCurrent = i === doneSets.length;
                    const isLastDone = i === doneSets.length - 1;

                    if (done) {
                      return (
                        <div
                          key={i}
                          className="grid grid-cols-[35px_1fr_1fr_46px] items-center gap-2"
                        >
                          <span className="text-center text-xs font-bold tabular-nums text-emerald-400">
                            {i + 1}
                          </span>
                          <div className="flex h-[48px] items-center justify-center rounded-[13px] border border-white/[0.06] bg-[#17171a] text-[16px] font-bold tabular-nums text-zinc-400">
                            {done.weight}
                          </div>
                          <div className="flex h-[48px] items-center justify-center rounded-[13px] border border-white/[0.06] bg-[#17171a] text-[16px] font-bold tabular-nums text-zinc-400">
                            {done.reps}
                          </div>
                          <button
                            type="button"
                            onClick={isLastDone ? undoLastSet : undefined}
                            title={
                              isLastDone ? "Toque para desfazer última série" : "Série concluída"
                            }
                            className="grid h-[46px] w-[46px] place-items-center rounded-[13px] bg-emerald-400 text-[#052e22] transition-transform active:scale-95"
                          >
                            <Check className="h-5 w-5" strokeWidth={2.6} />
                          </button>
                        </div>
                      );
                    }

                    if (isCurrent) {
                      return (
                        <div key={i} className="space-y-2">
                          <div className="grid grid-cols-[35px_1fr_1fr_46px] items-center gap-2">
                            <span className="text-center text-xs font-bold tabular-nums text-emerald-400">
                              {i + 1}
                            </span>
                            <input
                              aria-label={`Carga da série ${i + 1} em kg`}
                              inputMode="decimal"
                              placeholder="0"
                              value={weight}
                              onChange={(e) => setWeight(e.target.value)}
                              className="h-[49px] w-full rounded-[13px] border border-emerald-500/50 bg-[#1b1b1f] text-center text-[17px] font-bold tabular-nums text-foreground outline-hidden focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20"
                            />
                            <input
                              aria-label={`Repetições da série ${i + 1}`}
                              inputMode="numeric"
                              placeholder="10"
                              value={reps}
                              onChange={(e) => setReps(e.target.value)}
                              className="h-[49px] w-full rounded-[13px] border border-emerald-500/50 bg-[#1b1b1f] text-center text-[17px] font-bold tabular-nums text-foreground outline-hidden focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20"
                            />
                            <button
                              type="button"
                              onClick={completeSet}
                              aria-label={`Concluir série ${i + 1}`}
                              className="grid h-[46px] w-[46px] place-items-center rounded-[13px] border border-emerald-400/40 bg-emerald-500/15 text-emerald-400 transition-colors hover:bg-emerald-500 hover:text-[#052e22] active:scale-95"
                            >
                              <Check className="h-5 w-5" strokeWidth={2.5} />
                            </button>
                          </div>
                          {/* Ajuste fino rápido com uma mão */}
                          <div className="grid grid-cols-[35px_1fr_1fr_46px] items-center gap-2">
                            <span />
                            <div className="grid grid-cols-2 gap-1">
                              <button
                                type="button"
                                onClick={() => bumpWeight(-2.5)}
                                className="h-11 rounded-[11px] bg-[#18181b] text-[11px] font-bold text-zinc-400 active:bg-zinc-800"
                              >
                                −2.5
                              </button>
                              <button
                                type="button"
                                onClick={() => bumpWeight(2.5)}
                                className="h-11 rounded-[11px] bg-[#18181b] text-[11px] font-bold text-emerald-400 active:bg-zinc-800"
                              >
                                +2.5
                              </button>
                            </div>
                            <div className="grid grid-cols-2 gap-1">
                              <button
                                type="button"
                                onClick={() => bumpReps(-1)}
                                className="h-11 rounded-[11px] bg-[#18181b] text-[11px] font-bold text-zinc-400 active:bg-zinc-800"
                              >
                                −1
                              </button>
                              <button
                                type="button"
                                onClick={() => bumpReps(1)}
                                className="h-11 rounded-[11px] bg-[#18181b] text-[11px] font-bold text-emerald-400 active:bg-zinc-800"
                              >
                                +1
                              </button>
                            </div>
                            <span />
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={i}
                        className="grid grid-cols-[35px_1fr_1fr_46px] items-center gap-2 opacity-45"
                      >
                        <span className="text-center text-xs font-bold tabular-nums text-zinc-500">
                          {i + 1}
                        </span>
                        <div className="flex h-[48px] items-center justify-center rounded-[13px] border border-white/[0.06] bg-[#18181b] text-sm font-semibold tabular-nums text-zinc-500">
                          —
                        </div>
                        <div className="flex h-[48px] items-center justify-center rounded-[13px] border border-white/[0.06] bg-[#18181b] text-sm font-semibold tabular-nums text-zinc-500">
                          {current.target_reps ?? "10"}
                        </div>
                        <div className="grid h-[46px] w-[46px] place-items-center rounded-[13px] border border-white/[0.06] bg-[#202024] text-zinc-600">
                          <Check className="h-4 w-4" />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={addExtraSet}
                  className="mt-3 flex h-[48px] w-full items-center justify-center gap-2 rounded-[14px] border border-dashed border-white/15 bg-transparent text-xs font-semibold text-zinc-400 transition-colors hover:border-emerald-500/40 hover:text-emerald-400"
                >
                  <Plus className="h-4 w-4" /> Adicionar série
                </button>
              </>
            )}
          </div>
        </article>

        {/* Botão Próximo Exercício ou Finalizar */}
        {nextItem ? (
          <button
            type="button"
            onClick={() => go(1)}
            className="mt-3 flex h-[52px] w-full items-center justify-between rounded-[16px] border border-white/[0.08] bg-[#121215] px-4 text-xs font-semibold text-zinc-200 transition-colors hover:border-emerald-500/30"
          >
            <span className="truncate">
              Próximo:{" "}
              <strong className="font-bold text-foreground">
                {nextItem.exercises?.name ?? `Exercício ${setIndex + 2}`}
              </strong>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-emerald-400" />
          </button>
        ) : (
          <button
            type="button"
            onClick={finish}
            disabled={finishing}
            className="ft-cta mt-3 flex h-[52px] w-full items-center justify-center gap-2 rounded-[16px] text-sm transition-transform active:scale-[0.985]"
          >
            {finishing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" />
            )}
            Finalizar treino
          </button>
        )}
      </div>

      {/* Pill Flutuante do Cronômetro de Descanso */}
      {!state.pausedAt && state.restEndsAt && restLeft > 0 && (
        <div className="fixed bottom-4 left-1/2 z-50 flex h-[77px] w-[min(calc(100%-30px),400px)] -translate-x-1/2 lg:w-[min(calc(100%-30px),720px)] items-center gap-2 rounded-[22px] border border-emerald-400/25 bg-[#18181b]/95 p-2.5 pl-4 shadow-[0_10px_35px_rgba(0,0,0,0.55),0_0_25px_rgba(16,185,129,0.08)] backdrop-blur-xl">
          <div className="mr-auto">
            <span className="block text-[9px] font-bold uppercase tracking-[0.12em] text-emerald-400">
              DESCANSO
            </span>
            <strong className="text-[24px] font-bold leading-tight tabular-nums text-foreground">
              {formatClock(restLeft)}
            </strong>
          </div>
          <button
            type="button"
            onClick={() => addRest(15)}
            className="h-[47px] min-w-[58px] rounded-[14px] bg-emerald-500/15 px-3 text-xs font-bold text-emerald-400 transition-colors hover:bg-emerald-500/25"
          >
            +15s
          </button>
          <button
            type="button"
            onClick={() => setState({ ...state, restEndsAt: null })}
            className="h-[47px] min-w-[58px] rounded-[14px] bg-zinc-800 px-3 text-xs font-bold text-zinc-200 transition-colors hover:bg-zinc-700"
          >
            Pular
          </button>
        </div>
      )}

      {/* Barra de treino pausado */}
      {state.pausedAt && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 z-50 flex h-[77px] w-[min(calc(100%-30px),400px)] -translate-x-1/2 items-center gap-2 rounded-[22px] border border-amber-400/30 bg-[#18181b]/95 p-2.5 pl-4 shadow-[0_10px_35px_rgba(0,0,0,0.55)] backdrop-blur-xl lg:w-[min(calc(100%-30px),720px)]"
        >
          <div className="mr-auto">
            <span className="block text-[9px] font-bold uppercase tracking-[0.12em] text-amber-400">
              TREINO PAUSADO
            </span>
            <strong className="text-[24px] font-bold leading-tight tabular-nums text-foreground">
              {formatClock(elapsedSeconds)}
            </strong>
          </div>
          <button
            type="button"
            onClick={resumeWorkout}
            className="ft-cta flex h-[47px] items-center gap-2 rounded-[14px] px-5 text-sm"
          >
            <Play className="h-4 w-4" /> Retomar
          </button>
        </div>
      )}
    </main>
  );
}
