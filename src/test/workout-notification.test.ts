import { describe, expect, it } from "vitest";
import { buildWorkoutNotification } from "@/lib/workout-notification";

const base = {
  workoutId: "w1",
  workoutTitle: "Treino A",
  exerciseName: "Supino reto",
  setLabel: "Série 2 de 4",
  doneSets: 3,
  totalSets: 12,
};

describe("notificação do treino", () => {
  it("mostra progresso no título e exercício/série no corpo", () => {
    const n = buildWorkoutNotification({ ...base, mode: "working" });
    expect(n.title).toBe("Treino A · 3/12 séries");
    expect(n.body).toContain("Supino reto — Série 2 de 4");
    expect(n.actions.map((a) => a.action)).toEqual(["pause"]);
  });
  it("no descanso oferece pausar e +15s com horário de término", () => {
    const n = buildWorkoutNotification({
      ...base,
      mode: "resting",
      untilTs: new Date(2026, 11, 11, 14, 32).getTime(),
    });
    expect(n.body).toContain("14:32");
    expect(n.actions.map((a) => a.action)).toEqual(["pause", "add-rest"]);
  });
  it("pausado oferece retomar", () => {
    const n = buildWorkoutNotification({ ...base, mode: "paused" });
    expect(n.body).toContain("pausado");
    expect(n.actions.map((a) => a.action)).toEqual(["resume"]);
  });
});
