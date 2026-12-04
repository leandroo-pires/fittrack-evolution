import { queryOptions } from "@tanstack/react-query";
import { supabase } from "./supabase";
import type { BodyMetric, Exercise, Workout, WorkoutExercise } from "./types";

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
        workout_exercises: [...(w.workout_exercises ?? [])].sort((a, b) => a.position - b.position),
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
        .order("measured_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as BodyMetric[];
    },
  });

export async function uploadFile(bucket: string, path: string, file: File) {
  const { error } = await supabase.storage.from(bucket).upload(path, file, { upsert: true, contentType: file.type });
  if (error) throw error;
  return path;
}

export function fileExt(file: File) {
  return file.name.split(".").pop()?.toLowerCase() || "bin";
}
