import { AVATAR_BUCKET, supabase } from "./supabase";
import { MAX_UPLOAD_BYTES } from "./types";

/** Recorta ao centro em quadrado (256x256) e comprime no navegador antes do upload. */
export async function resizeAvatar(file: File, size = 256): Promise<Blob> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Selecione um arquivo de imagem válido (PNG, JPG ou WebP).");
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error("A imagem deve ter no máximo 10 MB.");
  }

  const bitmap = await createImageBitmap(file);
  const minSide = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - minSide) / 2;
  const sy = (bitmap.height - minSide) / 2;

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("Não foi possível processar a imagem.");
  }

  ctx.drawImage(bitmap, sx, sy, minSide, minSide, 0, 0, size, size);
  bitmap.close();

  const encode = (type: string, quality: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

  const blob = (await encode("image/webp", 0.82)) ?? (await encode("image/jpeg", 0.85));
  if (!blob) throw new Error("Falha ao converter a imagem.");
  return blob;
}

/** Envia o avatar para o bucket público `avatars` e salva a URL em `profiles.avatar_url`. */
export async function uploadUserAvatar(userId: string, file: File): Promise<string> {
  const blob = await resizeAvatar(file, 256);
  const ext = blob.type === "image/webp" ? "webp" : "jpg";
  const filePath = `${userId}/avatar.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(AVATAR_BUCKET)
    .upload(filePath, blob, {
      contentType: blob.type,
      upsert: true,
    });
  if (uploadError) throw uploadError;

  const { data } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(filePath);
  const publicUrl = `${data.publicUrl}?t=${Date.now()}`;

  const { error: profileError } = await supabase
    .from("profiles")
    .update({ avatar_url: publicUrl })
    .eq("id", userId);
  if (profileError) throw profileError;

  return publicUrl;
}

/** Remove o arquivo do bucket `avatars` e limpa `profiles.avatar_url`. */
export async function removeUserAvatar(userId: string): Promise<void> {
  await supabase.storage
    .from(AVATAR_BUCKET)
    .remove([`${userId}/avatar.webp`, `${userId}/avatar.jpg`]);

  const { error } = await supabase
    .from("profiles")
    .update({ avatar_url: null })
    .eq("id", userId);
  if (error) throw error;
}
