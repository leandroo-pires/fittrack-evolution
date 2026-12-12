import { queryOptions } from "@tanstack/react-query";
import { supabase } from "./supabase";

export type FriendDirection = "friend" | "incoming" | "outgoing";
export type FriendRelation = "none" | "outgoing" | "incoming" | "accepted";

export interface FriendRow {
  friendship_id: string;
  friend_id: string;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
  status: "pending" | "accepted";
  direction: FriendDirection;
  created_at: string;
}
export interface ProfileHit {
  id: string;
  username: string;
  avatar_url: string | null;
  relation: FriendRelation;
}
export interface FriendStats {
  total_workouts: number;
  workouts_7d: number;
  workouts_30d: number;
  minutes_30d: number;
  avg_minutes: number;
  last_workout_at: string | null;
  member_since: string | null;
  weekly: { week: string; count: number }[];
  top_groups: { group: string; sets: number }[];
}
export interface FriendWorkoutExercise {
  name: string;
  muscle_group: string;
  target_sets: number | null;
  target_reps: string | null;
  rest_seconds: number | null;
  target_duration_seconds: number | null;
}
export interface FriendWorkout {
  id: string;
  title: string;
  description: string | null;
  share_code: string | null;
  exercises: FriendWorkoutExercise[];
}

export const friendsQuery = (userId: string) =>
  queryOptions({
    queryKey: ["friends", userId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("list_friends");
      if (error) throw error;
      return (data ?? []) as FriendRow[];
    },
  });

export async function searchProfiles(query: string): Promise<ProfileHit[]> {
  const { data, error } = await supabase.rpc("search_profiles", { p_query: query });
  if (error) throw error;
  return (data ?? []) as ProfileHit[];
}

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

export const friendStatsQuery = (friendId: string) =>
  queryOptions({
    queryKey: ["friend-stats", friendId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("friend_stats", {
        p_friend_id: friendId,
        p_tz: timeZone(),
      });
      if (error) throw error;
      return data as FriendStats;
    },
  });

export const friendWorkoutsQuery = (friendId: string) =>
  queryOptions({
    queryKey: ["friend-workouts", friendId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("friend_workouts", { p_friend_id: friendId });
      if (error) throw error;
      return (data ?? []) as FriendWorkout[];
    },
  });

/** Quantos pedidos de amizade recebidos aguardam resposta (badge na navegação). */
export const incomingCount = (rows: FriendRow[] | undefined) =>
  (rows ?? []).filter((r) => r.direction === "incoming").length;
