import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ChevronRight, Pause, Play } from "lucide-react";
import { toast } from "sonner";
import { playBeep } from "@/lib/alert";
import {
  ACTIVE_EVENT,
  getActiveWorkoutBackup,
  writeActiveWorkoutBackup,
  type ActiveWorkoutBackup,
} from "@/lib/active-workout";
import { cardioRemainingSeconds, isCardioRunning } from "@/lib/cardio-timer";
import { formatClock, remainingSeconds } from "@/lib/rest-timer";
import { cn } from "@/lib/utils";

export function useActiveWorkoutBackup() {
  const [active, setActive] = useState<ActiveWorkoutBackup | null>(() => getActiveWorkoutBackup());

  useEffect(() => {
    const sync = () => setActive(getActiveWorkoutBackup());
    sync();
    window.addEventListener(ACTIVE_EVENT, sync);
    window.addEventListener("storage", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.removeEventListener(ACTIVE_EVENT, sync);
      window.removeEventListener("storage", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  return active;
}

export function ActiveWorkoutBar() {
  const active = useActiveWorkoutBackup();
  const [now, setNow] = useState(() => Date.now());
  const notifiedRestRef = useRef<number | null>(null);
  const notifiedCardioRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [active]);

  const activeNow = active ? (active.pausedAt ?? now) : now;
  const restLeft =
    active && !active.pausedAt && active.restEndsAt
      ? remainingSeconds(active.restEndsAt, activeNow)
      : 0;

  // Alerta global quando o descanso termina enquanto o treino está minimizado
  useEffect(() => {
    if (!active || active.pausedAt || !active.restEndsAt) {
      notifiedRestRef.current = null;
      return;
    }
    if (restLeft === 0 && notifiedRestRef.current !== active.restEndsAt) {
      notifiedRestRef.current = active.restEndsAt;
      navigator.vibrate?.([300, 120, 300]);
      playBeep();
      toast("Descanso finalizado — bora pra próxima série!");
      writeActiveWorkoutBackup(active.workoutId, { ...active, restEndsAt: null });
    }
  }, [active, restLeft]);

  // Alerta global quando um cardio em andamento termina enquanto o treino está minimizado
  useEffect(() => {
    if (!active || active.pausedAt || !active.cardio) return;
    const entries = Object.entries(active.cardio);
    if (entries.length === 0) return;

    let changed = false;
    const nextCardio = { ...active.cardio };
    const nextDone = { ...active.done };

    for (const [itemId, timer] of entries) {
      if (!isCardioRunning(timer)) continue;
      if (cardioRemainingSeconds(timer, now) === 0 && !notifiedCardioRef.current.has(itemId)) {
        notifiedCardioRef.current.add(itemId);
        delete nextCardio[itemId];
        nextDone[itemId] = [{ weight: 0, reps: 0, duration: Math.max(1, Math.round(timer.total)) }];
        changed = true;
      }
    }

    if (changed) {
      navigator.vibrate?.([300, 120, 300, 120, 300]);
      playBeep();
      toast("Cardio concluído! 🔥");
      writeActiveWorkoutBackup(active.workoutId, {
        ...active,
        cardio: nextCardio,
        done: nextDone,
      });
    }
  }, [active, now]);

  if (!active) return null;

  const elapsedSeconds = Math.max(
    0,
    (activeNow - active.startedAt - (active.pausedMs ?? 0)) / 1000,
  );
  const doneCount = Object.values(active.done ?? {}).reduce((acc, s) => acc + s.length, 0);

  const runningCardioEntry = !active.pausedAt
    ? Object.values(active.cardio ?? {}).find((t) => isCardioRunning(t))
    : undefined;
  const cardioLeft = runningCardioEntry ? cardioRemainingSeconds(runningCardioEntry, now) : 0;

  return (
    <Link
      to="/treino/$workoutId"
      params={{ workoutId: active.workoutId }}
      aria-label="Retomar treino em andamento"
      className={cn(
        "fixed bottom-[86px] left-1/2 z-40 flex h-[62px] w-[min(calc(100%-28px),402px)] -translate-x-1/2 items-center gap-3 rounded-[20px] border px-3.5 shadow-[0_12px_36px_rgba(0,0,0,0.65)] backdrop-blur-xl transition-transform active:scale-[0.985] lg:bottom-5 lg:left-auto lg:right-6 lg:w-[360px] lg:translate-x-0",
        active.pausedAt
          ? "border-amber-400/35 bg-[#18181b]/95"
          : "border-emerald-400/35 bg-[#141716]/95 shadow-[0_12px_36px_rgba(0,0,0,0.65),0_0_24px_rgba(16,185,129,0.12)]",
      )}
    >
      <span
        className={cn(
          "grid h-10 w-10 shrink-0 place-items-center rounded-[13px]",
          active.pausedAt
            ? "bg-amber-400/15 text-amber-300"
            : "bg-emerald-500/20 text-emerald-400",
        )}
      >
        {active.pausedAt ? (
          <Pause className="h-4 w-4" />
        ) : (
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
          </span>
        )}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span
            className={cn(
              "text-[9px] font-bold uppercase tracking-[0.11em]",
              active.pausedAt ? "text-amber-400" : "text-emerald-400",
            )}
          >
            {active.pausedAt
              ? "TREINO PAUSADO"
              : restLeft > 0
                ? `DESCANSO ${formatClock(restLeft)}`
                : cardioLeft > 0
                  ? `CARDIO ${formatClock(cardioLeft)}`
                  : "TREINO ATIVO"}
          </span>
          <span className="text-[10px] font-semibold tabular-nums text-zinc-400">
            · {formatClock(elapsedSeconds)}
          </span>
        </div>
        <p className="truncate text-[13px] font-bold text-foreground">
          {active.workoutTitle || "Sessão em andamento"}
          {doneCount > 0 && (
            <span className="ml-1.5 text-[11px] font-medium text-zinc-400">
              ({doneCount} {doneCount === 1 ? "série" : "séries"})
            </span>
          )}
        </p>
      </div>

      <span
        className={cn(
          "inline-flex h-9 shrink-0 items-center gap-1 rounded-[12px] px-3 text-xs font-bold",
          active.pausedAt
            ? "bg-amber-400 text-[#1c1303]"
            : "bg-emerald-400 text-[#052e22]",
        )}
      >
        <Play className="h-3.5 w-3.5 fill-current" />
        Abrir
        <ChevronRight className="h-3.5 w-3.5" />
      </span>
    </Link>
  );
}
