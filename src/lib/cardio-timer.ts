/** Cronômetro regressivo do cardio. Guarda só timestamps, então sobrevive a tela bloqueada/reload. */
export interface CardioTimer {
  /** duração-alvo em segundos (pode crescer com "+1 min") */
  total: number;
  /** quando o trecho atual começou (ms epoch); null = parado/pausado */
  startedAt: number | null;
  /** tempo acumulado em trechos anteriores (ms) */
  elapsedMs: number;
}

export const DEFAULT_CARDIO_SECONDS = 20 * 60;

export function newCardioTimer(total: number): CardioTimer {
  return { total, startedAt: null, elapsedMs: 0 };
}
export function cardioElapsedMs(t: CardioTimer, now: number): number {
  return t.elapsedMs + (t.startedAt === null ? 0 : Math.max(0, now - t.startedAt));
}
export function cardioElapsedSeconds(t: CardioTimer, now: number): number {
  return Math.floor(cardioElapsedMs(t, now) / 1000);
}
export function cardioRemainingSeconds(t: CardioTimer, now: number): number {
  return Math.max(0, Math.ceil((t.total * 1000 - cardioElapsedMs(t, now)) / 1000));
}
export function isCardioRunning(t: CardioTimer): boolean {
  return t.startedAt !== null;
}
export function isCardioStarted(t: CardioTimer, now: number): boolean {
  return t.startedAt !== null || cardioElapsedMs(t, now) > 0;
}
export function startCardio(t: CardioTimer, now: number): CardioTimer {
  return t.startedAt === null ? { ...t, startedAt: now } : t;
}
export function pauseCardio(t: CardioTimer, now: number): CardioTimer {
  if (t.startedAt === null) return t;
  return { ...t, startedAt: null, elapsedMs: cardioElapsedMs(t, now) };
}
export function addCardioTime(t: CardioTimer, seconds: number): CardioTimer {
  return { ...t, total: Math.max(1, t.total + seconds) };
}
/** "20 min", "1h05", "45 s" — para rótulos curtos. */
export function formatDurationLabel(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;
}
