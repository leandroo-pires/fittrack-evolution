import { describe, expect, it } from "vitest";
import { dayKey, groupByDay, monthGrid } from "@/lib/calendar";

describe("calendário", () => {
  it("monta semanas começando na segunda-feira", () => {
    // Dezembro/2026 começa numa terça-feira e tem 31 dias
    const weeks = monthGrid(2026, 11);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[0]?.[0]).toBeNull();
    expect(weeks[0]?.[1]?.getDate()).toBe(1);
    const days = weeks.flat().filter(Boolean);
    expect(days).toHaveLength(31);
  });
  it("agrupa registros por dia local", () => {
    const a = new Date(2026, 11, 10, 8, 0).toISOString();
    const b = new Date(2026, 11, 10, 19, 0).toISOString();
    const c = new Date(2026, 11, 11, 7, 0).toISOString();
    const g = groupByDay([{ completed_at: a }, { completed_at: b }, { completed_at: c }]);
    expect(g.get(dayKey(new Date(2026, 11, 10)))).toHaveLength(2);
    expect(g.get("2026-12-11")).toHaveLength(1);
  });
});
