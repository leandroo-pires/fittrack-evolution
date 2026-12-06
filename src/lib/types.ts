// Tipos alinhados ao schema em fittrack_schema.sql (escopo do projeto).
export type MediaType = "image" | "gif" | "video_url";

export interface Profile {
  id: string;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
}
export interface Exercise {
  id: string;
  user_id: string;
  name: string;
  muscle_group: string;
  notes: string | null;
  media_url: string | null;
  media_type: MediaType | null;
}
export interface Workout {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  share_code: string | null;
  created_at?: string;
}
export interface WorkoutExercise {
  id: string;
  workout_id: string;
  exercise_id: string;
  order_index: number;
  target_sets: number | null;
  target_reps: string | null;
  rest_seconds: number | null;
  /** Só para cardio: duração-alvo em segundos (null = usa o padrão). */
  target_duration_seconds: number | null;
  exercises?: Exercise | null;
}
export interface WorkoutLog {
  id: string;
  user_id: string;
  workout_id: string | null;
  workout_title: string;
  duration_seconds: number;
  completed_at: string;
}
export interface SetLog {
  id: string;
  workout_log_id: string;
  exercise_id: string | null;
  set_number: number;
  weight_kg: number;
  reps: number;
  /** Só para cardio: tempo realizado em segundos. */
  duration_seconds: number | null;
}
export interface BodyMetric {
  id: string;
  user_id: string;
  recorded_at: string;
  weight_kg: number | null;
  body_fat_pct: number | null;
  chest_cm: number | null;
  waist_cm: number | null;
  arm_cm: number | null;
  thigh_cm: number | null;
  /** Guarda o PATH no bucket privado progress-photos (não uma URL). */
  photo_front_url: string | null;
  photo_side_url: string | null;
  notes: string | null;
}

export const CARDIO_GROUP = "Cardio";
export const MUSCLE_GROUPS = [
  "Peito",
  "Costas",
  "Ombros",
  "Bíceps",
  "Tríceps",
  "Antebraço",
  "Trapézio",
  "Abdômen",
  "Lombar",
  "Quadríceps",
  "Posterior de coxa",
  "Glúteos",
  "Panturrilha",
  "Corpo inteiro",
  "Mobilidade",
  CARDIO_GROUP,
];

/** Exercícios do grupo Cardio são feitos por tempo, sem séries/carga/reps. */
export const isCardioGroup = (group: string | null | undefined) => group === CARDIO_GROUP;

/**
 * Grupos disponíveis: a lista padrão + grupos antigos já usados (ex.: "Braços", "Pernas", "Core")
 * para que exercícios cadastrados antes continuem classificáveis e filtráveis.
 */
export function muscleGroupOptions(used: Iterable<string | null | undefined> = []): string[] {
  const extra = [...new Set([...used].filter((g): g is string => !!g))].filter(
    (g) => !MUSCLE_GROUPS.includes(g),
  );
  return [...MUSCLE_GROUPS, ...extra.sort((a, b) => a.localeCompare(b, "pt-BR"))];
}
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
