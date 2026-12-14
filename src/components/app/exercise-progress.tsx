import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Dumbbell, Loader2, Trophy } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  exerciseHistoryQuery,
  exercisesQuery,
  loggedExercisesSummaryQuery,
} from "@/lib/queries";
import { formatDurationLabel } from "@/lib/cardio-timer";
import { isCardioGroup } from "@/lib/types";
import { cn } from "@/lib/utils";

type ChartMode = "max_weight" | "total_volume" | "max_reps";

const MODES: { key: ChartMode; label: string; unit: string }[] = [
  { key: "max_weight", label: "Carga máx.", unit: "kg" },
  { key: "total_volume", label: "Volume", unit: "kg" },
  { key: "max_reps", label: "Reps máx.", unit: "reps" },
];

const tooltipStyle = {
  background: "#18181b",
  border: "1px solid rgba(255,255,255,0.1)",
  borderRadius: 12,
  color: "#fafafa",
  fontSize: 12,
};

export function ExerciseProgressSection({ userId }: { userId: string }) {
  const { data: exercises = [] } = useQuery(exercisesQuery());
  const { data: summaries = [], isLoading: loadingSummary } = useQuery(
    loggedExercisesSummaryQuery(userId),
  );

  const options = useMemo(() => {
    const byId = new Map(exercises.map((e) => [e.id, e]));
    const seen = new Set<string>();
    const list: { id: string; name: string; muscle_group: string; count: number }[] = [];

    for (const s of summaries) {
      const ex = byId.get(s.exercise_id);
      if (!ex) continue;
      seen.add(ex.id);
      list.push({
        id: ex.id,
        name: ex.name,
        muscle_group: ex.muscle_group,
        count: s.session_count,
      });
    }
    for (const ex of exercises) {
      if (seen.has(ex.id)) continue;
      list.push({ id: ex.id, name: ex.name, muscle_group: ex.muscle_group, count: 0 });
    }
    return list;
  }, [exercises, summaries]);

  const [selectedId, setSelectedId] = useState<string>("");
  const [mode, setMode] = useState<ChartMode>("max_weight");

  useEffect(() => {
    if (!selectedId && options[0]) {
      setSelectedId(options[0].id);
    }
  }, [options, selectedId]);

  const selectedExercise = useMemo(
    () => exercises.find((e) => e.id === selectedId) ?? null,
    [exercises, selectedId],
  );
  const isCardio = isCardioGroup(selectedExercise?.muscle_group);

  const { data: sessions = [], isLoading: loadingHistory } = useQuery(
    exerciseHistoryQuery(selectedId),
  );

  const stats = useMemo(() => {
    if (sessions.length === 0) return null;
    const latest = sessions[0]!;
    let prWeight = 0;
    let prReps = 0;
    let prDuration = 0;
    for (const s of sessions) {
      if (s.max_weight > prWeight) prWeight = s.max_weight;
      if (s.max_reps > prReps) prReps = s.max_reps;
      if (s.total_duration > prDuration) prDuration = s.total_duration;
    }
    return { latest, prWeight, prReps, prDuration, count: sessions.length };
  }, [sessions]);

  const activeMeta = isCardio
    ? { key: "total_duration" as const, label: "Duração", unit: "min" }
    : (MODES.find((m) => m.key === mode) ?? MODES[0]!);

  const chartData = useMemo(() => {
    return [...sessions].reverse().map((s) => ({
      date: format(parseISO(s.completed_at), "dd/MM", { locale: ptBR }),
      value: isCardio
        ? Math.round((s.total_duration / 60) * 10) / 10
        : mode === "max_weight"
          ? s.max_weight
          : mode === "total_volume"
            ? s.total_volume
            : s.max_reps,
    }));
  }, [sessions, isCardio, mode]);

  if (!loadingSummary && options.length === 0) return null;

  return (
    <section className="ft-card p-4">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <span className="block text-[9px] font-bold uppercase tracking-[0.09em] text-zinc-500">
            PROGRESSÃO POR EXERCÍCIO
          </span>
          <strong className="mt-0.5 block text-base font-bold tracking-[-0.02em]">
            Cargas e repetições
          </strong>
        </div>
        {stats && (
          <span className="inline-flex items-center gap-1 rounded-[8px] bg-emerald-500/10 px-2 py-1 text-[10px] font-bold text-emerald-400">
            <Trophy className="h-3 w-3" />
            {isCardio
              ? formatDurationLabel(stats.prDuration)
              : `PR ${stats.prWeight} kg`}
          </span>
        )}
      </div>

      {/* Seletor de Exercício */}
      <Select value={selectedId} onValueChange={setSelectedId}>
        <SelectTrigger className="h-11 rounded-[13px] border-white/[0.08] bg-[#18181b] text-xs font-semibold">
          <SelectValue placeholder="Selecione um exercício" />
        </SelectTrigger>
        <SelectContent className="max-h-72">
          {options.map((opt) => (
            <SelectItem key={opt.id} value={opt.id}>
              {opt.name} · {opt.muscle_group}
              {opt.count > 0 ? ` (${opt.count}×)` : ""}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {loadingHistory ? (
        <div className="flex justify-center py-8">
          <Loader2 className="animate-spin text-emerald-400" />
        </div>
      ) : !stats ? (
        <div className="py-8 text-center">
          <Dumbbell className="mx-auto mb-2 h-6 w-6 text-zinc-600" />
          <p className="text-xs text-zinc-500">
            Conclua um treino com este exercício para acompanhar a evolução.
          </p>
        </div>
      ) : (
        <div className="mt-3.5 space-y-3.5">
          {/* Resumo KPIs do exercício */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-[13px] border border-white/[0.06] bg-[#18181b] p-2.5">
              <span className="block text-[9px] font-bold uppercase tracking-[0.07em] text-zinc-500">
                RECORDE
              </span>
              <strong className="mt-0.5 block text-sm font-bold tabular-nums text-emerald-400">
                {isCardio ? formatDurationLabel(stats.prDuration) : `${stats.prWeight} kg`}
              </strong>
            </div>
            <div className="rounded-[13px] border border-white/[0.06] bg-[#18181b] p-2.5">
              <span className="block text-[9px] font-bold uppercase tracking-[0.07em] text-zinc-500">
                ÚLTIMA VEZ
              </span>
              <strong className="mt-0.5 block truncate text-sm font-bold tabular-nums text-foreground">
                {isCardio
                  ? formatDurationLabel(stats.latest.total_duration)
                  : `${stats.latest.max_weight}kg × ${stats.latest.max_reps}`}
              </strong>
            </div>
            <div className="rounded-[13px] border border-white/[0.06] bg-[#18181b] p-2.5">
              <span className="block text-[9px] font-bold uppercase tracking-[0.07em] text-zinc-500">
                SESSÕES
              </span>
              <strong className="mt-0.5 block text-sm font-bold tabular-nums text-foreground">
                {stats.count}
              </strong>
            </div>
          </div>

          {/* Seletor de métrica (Força) */}
          {!isCardio && (
            <div className="flex gap-1.5">
              {MODES.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setMode(m.key)}
                  className={cn(
                    "min-h-8 flex-1 rounded-[10px] border px-2.5 text-[11px] font-semibold transition-colors",
                    mode === m.key
                      ? "border-emerald-400 bg-emerald-400 font-bold text-[#052e22]"
                      : "border-white/[0.08] bg-[#18181b] text-zinc-400",
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}

          {/* Gráfico de evolução */}
          {chartData.length >= 2 ? (
            <div className="h-40 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
                  <defs>
                    <linearGradient id="ftExArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis
                    dataKey="date"
                    stroke="#52525b"
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke="#52525b"
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                    domain={["auto", "auto"]}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(v) => [`${v} ${activeMeta.unit}`, activeMeta.label]}
                  />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke="#34d399"
                    strokeWidth={2.5}
                    fill="url(#ftExArea)"
                    dot={{ r: 3.5, fill: "#09090b", stroke: "#34d399", strokeWidth: 2.5 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-3 text-center text-[11px] text-zinc-500">
              Registe mais uma sessão com este exercício para visualizar o gráfico de evolução.
            </p>
          )}

          {/* Histórico detalhado das sessões */}
          <div className="space-y-1.5 border-t border-white/[0.08] pt-3">
            <span className="block text-[9px] font-bold uppercase tracking-[0.09em] text-zinc-500">
              REGISTOS ANTERIORES
            </span>
            <ul className="max-h-56 divide-y divide-white/[0.06] overflow-y-auto pr-1">
              {sessions.slice(0, 10).map((s) => (
                <li key={s.workout_log_id} className="py-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="font-bold text-foreground">
                      {format(parseISO(s.completed_at), "dd/MM/yyyy", { locale: ptBR })}
                    </strong>
                    <span className="truncate text-[11px] text-zinc-500">{s.workout_title}</span>
                  </div>
                  <p className="mt-1 tabular-nums text-[11px] text-zinc-300">
                    {s.sets
                      .map((set) =>
                        set.duration_seconds
                          ? formatDurationLabel(set.duration_seconds)
                          : `${set.set_number}ª: ${set.weight_kg}kg × ${set.reps}`,
                      )
                      .join(" · ")}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
