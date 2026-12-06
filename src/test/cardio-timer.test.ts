import { describe, expect, it } from "vitest";
import {
  addCardioTime,
  cardioElapsedSeconds,
  cardioRemainingSeconds,
  formatDurationLabel,
  newCardioTimer,
  pauseCardio,
  startCardio,
} from "@/lib/cardio-timer";

describe("cardio timer", () => {
  it("só conta depois de iniciar", () => {
    const t = newCardioTimer(600);
    expect(cardioRemainingSeconds(t, 5_000)).toBe(600);
    expect(cardioElapsedSeconds(t, 5_000)).toBe(0);
  });
  it("conta regressivamente e chega a zero", () => {
    const t = startCardio(newCardioTimer(60), 0);
    expect(cardioRemainingSeconds(t, 15_000)).toBe(45);
    expect(cardioRemainingSeconds(t, 90_000)).toBe(0);
  });
  it("pausar congela o tempo e retomar continua de onde parou", () => {
    let t = startCardio(newCardioTimer(120), 0);
    t = pauseCardio(t, 30_000);
    expect(cardioRemainingSeconds(t, 500_000)).toBe(90);
    t = startCardio(t, 500_000);
    expect(cardioRemainingSeconds(t, 510_000)).toBe(80);
  });
  it("+1 min amplia o total", () => {
    const t = addCardioTime(startCardio(newCardioTimer(60), 0), 60);
    expect(cardioRemainingSeconds(t, 30_000)).toBe(90);
  });
  it("formata rótulos de duração", () => {
    expect(formatDurationLabel(30)).toBe("30 s");
    expect(formatDurationLabel(1200)).toBe("20 min");
    expect(formatDurationLabel(3900)).toBe("1h05");
  });
});
