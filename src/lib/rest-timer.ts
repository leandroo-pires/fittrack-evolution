/** Seconds left on a rest countdown ending at `endsAt` (ms epoch). Never negative. */
export function remainingSeconds(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}
/** Adds seconds to a running countdown; an expired one restarts from now. */
export function extendRest(endsAt: number, now: number, seconds: number): number {
  return Math.max(endsAt, now) + seconds * 1000;
}
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
