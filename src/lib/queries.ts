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
