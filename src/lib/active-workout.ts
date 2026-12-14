import type { CardioTimer } from "./cardio-timer";

export interface DoneSet {
  weight: number;
  reps: number;
  /** Só cardio: tempo realizado em segundos */
  duration?: number;
  /** Indica se a série bateu o recorde pessoal do exercício */
  isPr?: boolean;
}

export interface ActiveWorkoutBackup {
  workoutId: string;
  workoutTitle?: string;
  startedAt: number;
  index: number;
  /** Séries concluídas por workout_exercises.id */
  done: Record<string, DoneSet[]>;
  /** Séries extras adicionadas pelo utilizador por workout_exercises.id */
  extraSets?: Record<string, number>;
  /** Cronómetros de cardio por workout_exercises.id */
  cardio?: Record<string, CardioTimer>;
  restEndsAt: number | null;
  /** Treino pausado desde (ms epoch); null/undefined = em andamento */
  pausedAt?: number | null;
  /** Total de tempo já pausado (ms), descontado do cronómetro do treino */
  pausedMs?: number;
  /** Cardios que estavam a decorrer ao pausar */
  pausedCardio?: string[];
}

export const ACTIVE_PREFIX = "fittrack:active:";
export const ACTIVE_EVENT = "fittrack:active-workout";
const MAX_BACKUP_AGE_MS = 12 * 60 * 60 * 1000;

export const storageKey = (id: string) => `${ACTIVE_PREFIX}${id}`;

function emitChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(ACTIVE_EVENT));
  }
}

export function readActiveWorkoutBackup(workoutId: string): ActiveWorkoutBackup | null {
  try {
    const raw = localStorage.getItem(storageKey(workoutId));
    if (!raw) return null;
    const b = JSON.parse(raw) as ActiveWorkoutBackup;
    if (typeof b.startedAt !== "number" || Date.now() - b.startedAt > MAX_BACKUP_AGE_MS) {
      localStorage.removeItem(storageKey(workoutId));
      return null;
    }
    return { ...b, workoutId };
  } catch {
    return null;
  }
}

export function writeActiveWorkoutBackup(workoutId: string, backup: ActiveWorkoutBackup): void {
  try {
    localStorage.setItem(storageKey(workoutId), JSON.stringify({ ...backup, workoutId }));
    emitChange();
  } catch {
    /* ignora falha de quota */
  }
}

export function clearActiveWorkoutBackup(workoutId: string): void {
  try {
    localStorage.removeItem(storageKey(workoutId));
    emitChange();
  } catch {
    /* ignora */
  }
}

export function getActiveWorkoutBackup(): ActiveWorkoutBackup | null {
  if (typeof localStorage === "undefined") return null;
  let latest: ActiveWorkoutBackup | null = null;
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key || !key.startsWith(ACTIVE_PREFIX)) continue;
    const id = key.slice(ACTIVE_PREFIX.length);
    const backup = readActiveWorkoutBackup(id);
    if (backup && (!latest || backup.startedAt > latest.startedAt)) {
      latest = backup;
    }
  }
  return latest;
}
