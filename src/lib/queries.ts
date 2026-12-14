import { queryOptions } from "@tanstack/react-query";
import { supabase, PHOTO_BUCKET } from "./supabase";
import type {
  BodyMetric,
  Exercise,
  Profile,
  SetLog,
  Workout,
  WorkoutExercise,
  WorkoutLog,
} from "./types";

export const exercisesQuery = () =>
  queryOptions({
    queryKey: ["exercises"],
    queryFn: async () => {
      const { data, error } = await supabase.from("exercises").select("*").order("name");
      if (error) throw error;
      return (data ?? []) as Exercise[];
    },
  });

export type WorkoutWithItems = Workout & { workout_exercises: WorkoutExercise[] };

export const sortItems = (items: WorkoutExercise[] | null | undefined) =>
  [...(items ?? [])].sort((a, b) => a.order_index - b.order_index);

export const workoutsQuery = (userId: string) =>
  queryOptions({
    queryKey: ["workouts", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("workouts")
        .select("*, workout_exercises(*, exercises(*))")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return ((data ?? []) as WorkoutWithItems[]).map((w) => ({
        ...w,
        workout_exercises: sortItems(w.workout_exercises),
      }));
    },
  });

export const bodyMetricsQuery = (userId: string) =>
  queryOptions({
    queryKey: ["body_metrics", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("body_metrics")
        .select("*")
        .eq("user_id", userId)
        .order("recorded_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as BodyMetric[];
    },
  });

/** Sessões concluídas desde `sinceIso` (para o gráfico de frequência). */
export const workoutLogsQuery = (userId: string, sinceIso: string) =>
  queryOptions({
    queryKey: ["workout_logs", userId, sinceIso.slice(0, 10)],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("workout_logs")
        .select("id, completed_at")
        .eq("user_id", userId)
        .gte("completed_at", sinceIso)
        .order("completed_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Pick<WorkoutLog, "id" | "completed_at">[];
    },
  });

export const profileQuery = (userId: string) =>
  queryOptions({
    queryKey: ["profile", userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).single();
      if (error) throw error;
      return data as Profile;
    },
  });

/**
 * Séries da última sessão em que cada exercício apareceu (sobrecarga progressiva, RF05).
 * Como a sessão só é gravada ao finalizar, a sessão em andamento nunca entra aqui.
 */
export async function lastSetsByExercise(exerciseIds: string[]): Promise<Record<string, SetLog[]>> {
  const result: Record<string, SetLog[]> = {};
  if (!exerciseIds.length) return result;
  const { data: logs, error: logsError } = await supabase
    .from("workout_logs")
    .select("id")
    .order("completed_at", { ascending: false })
    .limit(60);
  if (logsError) throw logsError;
  const order = (logs ?? []).map((l) => (l as { id: string }).id);
  if (!order.length) return result;
  const { data: sets, error } = await supabase
    .from("set_logs")
    .select("*")
    .in("workout_log_id", order)
    .in("exercise_id", exerciseIds);
  if (error) throw error;
  const rank = new Map(order.map((id, i) => [id, i]));
  for (const s of (sets ?? []) as SetLog[]) {
    if (!s.exercise_id) continue;
    const bucket = result[s.exercise_id];
    if (!bucket) {
      result[s.exercise_id] = [s];
      continue;
    }
    const current = rank.get(bucket[0]?.workout_log_id ?? "") ?? Infinity;
    const candidate = rank.get(s.workout_log_id) ?? Infinity;
    if (candidate < current) result[s.exercise_id] = [s];
    else if (candidate === current) bucket.push(s);
  }
  for (const k of Object.keys(result)) result[k]?.sort((a, b) => a.set_number - b.set_number);
  return result;
}

export interface ExerciseSessionHistory {
  workout_log_id: string;
  workout_title: string;
  completed_at: string;
  sets: SetLog[];
  max_weight: number;
  max_reps: number;
  total_volume: number;
  total_duration: number;
}

/** Histórico completo de sessões de um exercício específico (ordenado da mais recente para a mais antiga). */
export const exerciseHistoryQuery = (exerciseId: string) =>
  queryOptions({
    queryKey: ["exercise-history", exerciseId],
    enabled: !!exerciseId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("set_logs")
        .select(
          "id, workout_log_id, exercise_id, set_number, weight_kg, reps, duration_seconds, workout_logs!inner(id, workout_title, completed_at)",
        )
        .eq("exercise_id", exerciseId);
      if (error) throw error;

      type RawRow = SetLog & {
        workout_logs:
          | { id: string; workout_title: string; completed_at: string }
          | { id: string; workout_title: string; completed_at: string }[];
      };

      const grouped = new Map<string, ExerciseSessionHistory>();
      for (const raw of (data ?? []) as RawRow[]) {
        const wl = Array.isArray(raw.workout_logs) ? raw.workout_logs[0] : raw.workout_logs;
        if (!wl) continue;
        const set: SetLog = {
          id: raw.id,
          workout_log_id: raw.workout_log_id,
          exercise_id: raw.exercise_id,
          set_number: raw.set_number,
          weight_kg: Number(raw.weight_kg) || 0,
          reps: Number(raw.reps) || 0,
          duration_seconds: raw.duration_seconds ?? null,
        };
        const existing = grouped.get(wl.id);
        if (!existing) {
          grouped.set(wl.id, {
            workout_log_id: wl.id,
            workout_title: wl.workout_title,
            completed_at: wl.completed_at,
            sets: [set],
            max_weight: set.weight_kg,
            max_reps: set.reps,
            total_volume: set.weight_kg * set.reps,
            total_duration: set.duration_seconds ?? 0,
          });
        } else {
          existing.sets.push(set);
          existing.max_weight = Math.max(existing.max_weight, set.weight_kg);
          existing.max_reps = Math.max(existing.max_reps, set.reps);
          existing.total_volume += set.weight_kg * set.reps;
          existing.total_duration += set.duration_seconds ?? 0;
        }
      }

      const sessions = [...grouped.values()];
      for (const s of sessions) {
        s.sets.sort((a, b) => a.set_number - b.set_number);
        s.total_volume = Math.round(s.total_volume * 10) / 10;
      }
      sessions.sort(
        (a, b) => new Date(b.completed_at).getTime() - new Date(a.completed_at).getTime(),
      );
      return sessions;
    },
  });

export interface LoggedExerciseSummary {
  exercise_id: string;
  session_count: number;
  last_performed_at: string;
}

/** Lista de exercícios já executados pelo utilizador, ordenados pelo mais recente. */
export const loggedExercisesSummaryQuery = (userId: string) =>
  queryOptions({
    queryKey: ["logged-exercises-summary", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("set_logs")
        .select("exercise_id, workout_log_id, workout_logs!inner(user_id, completed_at)")
        .eq("workout_logs.user_id", userId)
        .not("exercise_id", "is", null);
      if (error) throw error;

      type Row = {
        exercise_id: string | null;
        workout_log_id: string;
        workout_logs: { completed_at: string } | { completed_at: string }[];
      };

      const map = new Map<string, { logs: Set<string>; last: string }>();
      for (const r of (data ?? []) as Row[]) {
        if (!r.exercise_id) continue;
        const wl = Array.isArray(r.workout_logs) ? r.workout_logs[0] : r.workout_logs;
        const dt = wl?.completed_at ?? "";
        const entry = map.get(r.exercise_id);
        if (!entry) {
          map.set(r.exercise_id, { logs: new Set([r.workout_log_id]), last: dt });
        } else {
          entry.logs.add(r.workout_log_id);
          if (dt > entry.last) entry.last = dt;
        }
      }

      return [...map.entries()]
        .map(([exercise_id, v]) => ({
          exercise_id,
          session_count: v.logs.size,
          last_performed_at: v.last,
        }))
        .sort((a, b) => b.last_performed_at.localeCompare(a.last_performed_at));
    },
  });

export async function uploadFile(bucket: string, path: string, file: File) {
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, file, { upsert: true, contentType: file.type });
  if (error) throw error;
  return path;
}

export function fileExt(file: File) {
  return file.name.split(".").pop()?.toLowerCase() || "bin";
}

/** URLs assinadas (1h) para as fotos do bucket privado. */
export async function signedPhotoUrls(paths: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(paths.filter(Boolean))];
  if (!unique.length) return {};
  const { data, error } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(unique, 3600);
  if (error) throw error;
  const out: Record<string, string> = {};
  for (const item of data ?? []) if (item.path && item.signedUrl) out[item.path] = item.signedUrl;
  return out;
}
