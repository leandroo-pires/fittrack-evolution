import { addDays, format, startOfMonth } from "date-fns";

/** Chave local do dia (yyyy-MM-dd), no fuso do aparelho. */
export const dayKey = (d: Date) => format(d, "yyyy-MM-dd");

/** Semanas do mês começando na segunda-feira; dias fora do mês são null. */
export function monthGrid(year: number, month: number): (Date | null)[][] {
  const first = startOfMonth(new Date(year, month, 1));
  const lead = (first.getDay() + 6) % 7; // segunda = 0
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 0; d < days; d++) cells.push(addDays(first, d));
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (Date | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export function groupByDay<T extends { completed_at: string }>(logs: T[]): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const l of logs) {
    const key = dayKey(new Date(l.completed_at));
    const list = map.get(key);
    if (list) list.push(l);
    else map.set(key, [l]);
  }
  return map;
}
