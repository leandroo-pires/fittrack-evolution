let ctx: AudioContext | null = null;

/** Chame dentro de um toque do usuário (ex.: concluir série) para liberar o áudio no celular. */
export function primeAudio() {
  if (typeof window === "undefined") return;
  try {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    ctx ??= new Ctor();
    void ctx.resume();
  } catch {
    /* sem áudio: segue só com vibração */
  }
}

/** Três bipes curtos ao fim do descanso. */
export function playBeep() {
  if (!ctx) return;
  try {
    for (let i = 0; i < 3; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.value = 0.15;
      osc.connect(gain).connect(ctx.destination);
      const start = ctx.currentTime + i * 0.28;
      osc.start(start);
      osc.stop(start + 0.18);
    }
  } catch {
    /* ignore */
  }
}
