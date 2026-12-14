import { useMemo, useState } from "react";
import { Check, ChevronLeft, Clock, Dumbbell, Play, Search, X } from "lucide-react";
import { isCardioGroup, muscleGroupOptions, type Exercise } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Miniatura leve: não toca vídeo automaticamente (a grade pode ter dezenas de itens). */
export function ExerciseThumb({
  exercise,
  className,
}: {
  exercise: Pick<Exercise, "media_url" | "media_type"> | null | undefined;
  className?: string;
}) {
  const base = "flex items-center justify-center overflow-hidden bg-[#1b1b1f] text-zinc-600";
  if (!exercise?.media_url)
    return (
      <div className={cn(base, className)}>
        <Dumbbell className="h-5 w-5" />
      </div>
    );
  if (exercise.media_type === "video_url")
    return (
      <div className={cn(base, className)}>
        <Play className="h-5 w-5" />
      </div>
    );
  return (
    <img
      src={exercise.media_url}
      alt=""
      loading="lazy"
      className={cn("bg-[#0c0c0e] object-contain", className)}
    />
  );
}

interface Props {
  exercises: Exercise[];
  /** "multi": marca vários e confirma no rodapé; "single": toque escolhe e volta. */
  mode: "single" | "multi";
  /** exercícios que já estão na ficha (aparecem sinalizados) */
  inWorkoutIds: string[];
  /** em "single": exercício atual da linha */
  currentId?: string | undefined;
  onConfirm: (ids: string[]) => void;
  onBack: () => void;
}

export function ExercisePicker({
  exercises,
  mode,
  inWorkoutIds,
  currentId,
  onConfirm,
  onBack,
}: Props) {
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);

  // Grupos que existem na biblioteca do usuário, com contagem (na ordem padrão).
  const groups = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of exercises) counts.set(e.muscle_group, (counts.get(e.muscle_group) ?? 0) + 1);
    return muscleGroupOptions(counts.keys())
      .filter((g) => counts.has(g))
      .map((g) => ({ name: g, count: counts.get(g) ?? 0 }));
  }, [exercises]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exercises.filter(
      (e) => (!group || e.muscle_group === group) && (!q || e.name.toLowerCase().includes(q)),
    );
  }, [exercises, group, search]);

  const inWorkout = useMemo(() => new Set(inWorkoutIds), [inWorkoutIds]);
  const hasFilter = !!group || !!search.trim();

  function pick(id: string) {
    if (mode === "single") return onConfirm([id]);
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }

  return (
    <div className="min-w-0 max-w-full space-y-3">
      <div className="sticky top-0 z-10 -mx-6 -mt-1 space-y-3 bg-[#121215]/95 px-6 pb-2 pt-1 backdrop-blur-xl">
        <button
          type="button"
          onClick={onBack}
          className="-ml-2 inline-flex h-11 items-center gap-1 rounded-[12px] px-2 text-xs font-semibold text-zinc-400 transition-colors hover:text-foreground"
        >
          <ChevronLeft className="h-4 w-4" /> Voltar à ficha
        </button>

        <label className="flex h-12 items-center gap-2.5 rounded-[14px] border border-white/[0.08] bg-[#1b1b1f] px-3.5 focus-within:border-emerald-500/60">
          <Search className="h-4 w-4 shrink-0 text-zinc-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar exercício"
            aria-label="Buscar exercício"
            className="w-full border-0 bg-transparent text-[13px] text-foreground outline-hidden placeholder:text-zinc-500"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Limpar busca"
              className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-zinc-500 hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </label>

        {/* Grupos musculares com contagem */}
        <div
          role="group"
          aria-label="Filtrar por grupo muscular"
          className="-mx-6 flex gap-2 overflow-x-auto px-6 pb-1 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {[{ name: null as string | null, count: exercises.length }, ...groups].map((g) => (
            <button
              key={g.name ?? "all"}
              type="button"
              aria-pressed={group === g.name}
              onClick={() => setGroup(g.name)}
              className={cn(
                "inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-[13px] border px-3.5 text-[11px] font-semibold transition-colors",
                group === g.name
                  ? "border-emerald-400 bg-emerald-400 font-bold text-[#052e22]"
                  : "border-white/[0.08] bg-[#18181b] text-zinc-400 hover:text-foreground",
              )}
            >
              {g.name ?? "Todos"}
              <span
                className={cn(
                  "tabular-nums",
                  group === g.name ? "text-[#052e22]/70" : "text-zinc-600",
                )}
              >
                {g.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {exercises.length === 0 ? (
        <p className="py-10 text-center text-xs text-zinc-500">
          Cadastre exercícios na aba Exercícios primeiro.
        </p>
      ) : filtered.length === 0 ? (
        <div className="py-10 text-center">
          <p className="text-xs text-zinc-500">Nenhum exercício encontrado.</p>
          {hasFilter && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setGroup(null);
              }}
              className="mt-3 h-11 rounded-[13px] px-4 text-xs font-semibold text-emerald-400"
            >
              Limpar filtros
            </button>
          )}
        </div>
      ) : (
        <>
          <p className="text-[11px] tabular-nums text-zinc-500">
            {filtered.length} {filtered.length === 1 ? "exercício" : "exercícios"}
            {mode === "multi" && " · toque para marcar vários"}
          </p>
          <ul className="grid grid-cols-2 gap-2.5 lg:grid-cols-3">
            {filtered.map((ex) => {
              const isSel = mode === "multi" ? selected.includes(ex.id) : ex.id === currentId;
              const order = selected.indexOf(ex.id) + 1;
              return (
                <li key={ex.id}>
                  <button
                    type="button"
                    onClick={() => pick(ex.id)}
                    aria-pressed={isSel}
                    className={cn(
                      "relative block w-full overflow-hidden rounded-[16px] border bg-[#18181b] text-left transition-[transform,border-color] active:scale-[0.985]",
                      isSel ? "border-emerald-400" : "border-white/[0.08] hover:border-white/20",
                    )}
                  >
                    <div className="relative">
                      <ExerciseThumb exercise={ex} className="h-[92px] w-full lg:h-[104px]" />
                      <span className="absolute left-2 top-2 rounded-[6px] bg-[#09090b]/80 px-1.5 py-0.5 text-[9px] font-bold text-zinc-300 backdrop-blur-md">
                        {ex.muscle_group}
                      </span>
                      {isSel && (
                        <span className="absolute right-2 top-2 grid h-6 min-w-6 place-items-center rounded-full bg-emerald-400 px-1 text-[11px] font-extrabold tabular-nums text-[#052e22]">
                          {mode === "multi" ? (
                            order
                          ) : (
                            <Check className="h-3.5 w-3.5" strokeWidth={3} />
                          )}
                        </span>
                      )}
                    </div>
                    <div className="space-y-0.5 p-2.5">
                      <strong className="line-clamp-2 block text-[12.5px] font-semibold leading-snug">
                        {ex.name}
                      </strong>
                      <span className="flex items-center gap-1 text-[10px] text-zinc-500">
                        {isCardioGroup(ex.muscle_group) && (
                          <>
                            <Clock className="h-3 w-3" /> por tempo
                          </>
                        )}
                        {inWorkout.has(ex.id) && mode === "multi" && (
                          <span className="font-semibold text-emerald-400/80">já na ficha</span>
                        )}
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {mode === "multi" && (
        <div className="sticky bottom-0 z-10 -mx-6 -mb-6 border-t border-white/[0.08] bg-[#121215]/95 px-6 pb-5 pt-3 backdrop-blur-xl">
          <button
            type="button"
            disabled={selected.length === 0}
            onClick={() => onConfirm(selected)}
            className="ft-cta flex h-12 w-full items-center justify-center gap-2 rounded-[15px] text-sm disabled:opacity-40"
          >
            <Check className="h-4 w-4" />
            {selected.length === 0
              ? "Marque os exercícios"
              : `Adicionar ${selected.length} ${selected.length === 1 ? "exercício" : "exercícios"}`}
          </button>
        </div>
      )}
    </div>
  );
}
