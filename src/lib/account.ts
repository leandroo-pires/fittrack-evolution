import { supabase, AVATAR_BUCKET, EXERCISE_BUCKET, PHOTO_BUCKET } from "./supabase";

const PAGE = 1000;

/** Busca todas as linhas de uma tabela (o PostgREST limita 1000 por requisição). */
async function fetchAll(table: string, select: string, orderCol: string) {
  const rows: unknown[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from(table)
      .select(select)
      .order(orderCol)
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

/** Reúne os dados da pessoa e dispara o download de um JSON. */
export async function exportMyData(userId: string) {
  const [profile, exercises, workouts, workoutLogs, bodyMetrics] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).single(),
    fetchAll("exercises", "*", "created_at"),
    fetchAll("workouts", "*, workout_exercises(*)", "created_at"),
    fetchAll("workout_logs", "*, set_logs(*)", "completed_at"),
    fetchAll("body_metrics", "*", "recorded_at"),
  ]);
  if (profile.error) throw profile.error;

  const payload = {
    exported_at: new Date().toISOString(),
    note: "As colunas photo_*_url dos registros corporais guardam o caminho das fotos privadas; os arquivos de imagem não estão neste JSON.",
    profile: profile.data,
    exercises,
    workouts,
    workout_logs: workoutLogs,
    body_metrics: bodyMetrics,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `fittrack-meus-dados-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Apaga todos os arquivos da pasta `<userId>/` de um bucket. Falha se algum não puder ser removido. */
async function removeFolder(bucket: string, folder: string) {
  const store = supabase.storage.from(bucket);
  for (let round = 0; round < 500; round++) {
    const { data, error } = await store.list(folder, { limit: 100 });
    if (error) throw error;
    const files = (data ?? []).filter((f) => f.id);
    if (files.length === 0) return;
    const { data: removed, error: rmError } = await store.remove(
      files.map((f) => `${folder}/${f.name}`),
    );
    if (rmError) throw rmError;
    if (!removed || removed.length === 0) throw new Error("Não foi possível apagar seus arquivos.");
  }
  throw new Error("Muitos arquivos para apagar de uma vez. Tente novamente.");
}

/**
 * Exclusão definitiva: primeiro os arquivos (fotos e mídias), depois a conta,
 * que leva junto todos os registros do banco. Se algo falhar nos arquivos,
 * a conta é mantida para a pessoa poder tentar de novo.
 */
export async function deleteMyAccount(userId: string) {
  await removeFolder(AVATAR_BUCKET, userId);
  await removeFolder(PHOTO_BUCKET, userId);
  await removeFolder(EXERCISE_BUCKET, userId);
  const { error } = await supabase.rpc("delete_my_account");
  if (error) throw error;
}
