/** Extrai a mensagem de erros do Supabase (objetos simples, não `Error`) e de `Error` comuns. */
export function errorMessage(e: unknown, fallback: string): string {
  if (e && typeof e === "object" && "message" in e) {
    const m = (e as { message: unknown }).message;
    if (typeof m === "string" && m) return m;
  }
  return fallback;
}
