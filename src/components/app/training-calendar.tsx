import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { addMonths, endOfMonth, format, isSameMonth, startOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { dayKey, groupByDay, monthGrid } from "@/lib/calendar";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import type { WorkoutLog } from "@/lib/types";

type Log = Pick<WorkoutLog, "id" | "workout_title" | "duration_seconds" | "completed_at">;

const WEEKDAYS = ["S", "T", "Q", "Q", "S", "S", "D"];

/** Calendário mensal com os dias em que você treinou. */
export function TrainingCalendar({ userId }: { userId: string }) {
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [selected, setSelected] = useState<string | null>(null);
  const isCurrent = isSameMonth(month, new Date());

  const { data: logs = [], isLoading } = useQuery({
    queryKey: ["workout_logs", userId, "month", format(month, "yyyy-MM")],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("workout_logs")
        .select("id, workout_title, duration_seconds, completed_at")
        .eq("user_id", userId)
        .gte("completed_at", month.toISOString())
        .lte("completed_at", endOfMonth(month).toISOString())
        .order("completed_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Log[];
    },
  });

  const byDay = useMemo(() => groupByDay(logs), [logs]);
  const weeks = useMemo(() => monthGrid(month.getFullYear(), month.getMonth()), [month]);
  const todayKey = dayKey(new Date());
  const selectedLogs = selected ? (byDay.get(selected) ?? []) : [];
  const rawTitle = format(month, "MMMM 'de' yyyy", { locale: ptBR });
  const title = rawTitle.charAt(0).toUpperCase() + rawTitle.slice(1);

  function go(delta: number) {
    setMonth((m) => addMonths(m, delta));
    setSelected(null);
  }

  return (
    <section className="ft-card p-4" aria-label="Calendário de treinos">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <span className="block text-[9px] font-bold uppercase tracking-[0.09em] text-zinc-500">
            CALENDÁRIO DE TREINOS
          </span>
          <strong className="mt-0.5 block text-base font-bold tracking-[-0.02em]">{title}</strong>
        </div>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => go(-1)}
            aria-label="Mês anterior"
            className="grid h-11 w-11 place-items-center rounded-[13px] bg-[#18181b] text-zinc-300 hover:bg-zinc-800"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => go(1)}
            disabled={isCurrent}
            aria-label="Próximo mês"
            className="grid h-11 w-11 place-items-center rounded-[13px] bg-[#18181b] text-zinc-300 hover:bg-zinc-800 disabled:opacity-30"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center" role="grid">
        {WEEKDAYS.map((d, i) => (
          <span key={i} className="pb-1 text-[9px] font-bold text-zinc-600" role="columnheader">
            {d}
          </span>
        ))}
        {weeks.flat().map((d, i) => {
          if (!d) return <span key={i} />;
          const key = dayKey(d);
          const count = byDay.get(key)?.length ?? 0;
          const isToday = key === todayKey;
          const isSel = key === selected;
          return (
            <button
              key={key}
              type="button"
              role="gridcell"
              disabled={count === 0}
              onClick={() => setSelected(isSel ? null : key)}
              aria-label={`${format(d, "d 'de' MMMM", { locale: ptBR })}${count ? `, ${count} ${count === 1 ? "treino" : "treinos"}` : ""}`}
              aria-pressed={count > 0 ? isSel : undefined}
              className={cn(
                "relative grid aspect-square min-h-10 place-items-center rounded-[12px] text-[12px] tabular-nums transition-colors",
                count > 0
                  ? "bg-emerald-500 font-extrabold text-[#052e22] hover:bg-emerald-400"
                  : "text-zinc-500 disabled:cursor-default",
                isToday && count === 0 && "ring-1 ring-emerald-400/60",
                isSel && "ring-2 ring-white",
              )}
            >
              {d.getDate()}
              {count > 1 && (
                <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-[#052e22] px-1 text-[9px] font-extrabold text-emerald-300 ring-1 ring-emerald-400/50">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <p className="mt-3 text-[11px] text-zinc-500">
        {isLoading
          ? "Carregando..."
          : logs.length === 0
            ? "Nenhum treino neste mês."
            : `${logs.length} ${logs.length === 1 ? "treino" : "treinos"} em ${byDay.size} ${byDay.size === 1 ? "dia" : "dias"}`}
      </p>

      {selectedLogs.length > 0 && (
        <ul className="mt-2 space-y-1.5 border-t border-white/[0.06] pt-3">
          {selectedLogs.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-3 text-[12px]">
              <span className="min-w-0 truncate font-semibold">{l.workout_title}</span>
              <span className="shrink-0 tabular-nums text-zinc-500">
                {format(new Date(l.completed_at), "HH:mm")} ·{" "}
                {Math.max(1, Math.round(l.duration_seconds / 60))} min
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
