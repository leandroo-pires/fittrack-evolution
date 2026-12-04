// Column names assumed for the user's existing Supabase tables.
export interface Profile { id: string; full_name: string | null; avatar_url: string | null }
export interface Exercise {
  id: string; user_id: string | null; name: string; muscle_group: string;
  notes: string | null; media_url: string | null; media_type: string | null;
}
export interface Workout { id: string; user_id: string; name: string; description: string | null; share_code: string | null; created_at?: string }
export interface WorkoutExercise {
  id: string; workout_id: string; exercise_id: string; position: number;
  sets: number; reps: number; rest_seconds: number; exercises?: Exercise | null;
}
export interface WorkoutLog { id: string; user_id: string; workout_id: string; started_at: string; finished_at: string | null; duration_seconds: number | null }
export interface SetLog { id: string; workout_log_id: string; exercise_id: string; set_number: number; weight_kg: number; reps: number; created_at: string }
export interface BodyMetric {
  id: string; user_id: string; measured_at: string; weight_kg: number | null; body_fat_pct: number | null;
  chest_cm: number | null; waist_cm: number | null; hip_cm: number | null; arm_cm: number | null; thigh_cm: number | null;
  photo_front_path: string | null; photo_side_path: string | null;
}

export const MUSCLE_GROUPS = ["Peito", "Costas", "Pernas", "Ombros", "Bíceps", "Tríceps", "Abdômen", "Glúteos", "Panturrilha", "Cardio"];
