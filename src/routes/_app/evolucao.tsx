import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { addDays, format, parseISO, startOfWeek, subWeeks } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Camera, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ExerciseProgressSection } from "@/components/app/exercise-progress";
import { PageHeader } from "@/components/app/page-header";
import { TrainingCalendar } from "@/components/app/training-calendar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  bodyMetricsQuery,
  fileExt,
  signedPhotoUrls,
  uploadFile,
  workoutLogsQuery,
} from "@/lib/queries";
import { PHOTO_BUCKET, supabase } from "@/lib/supabase";
import { MAX_UPLOAD_BYTES, type BodyMetric } from "@/lib/types";
import { useAuth } from "@/lib/auth";
import { pageHead } from "@/lib/head";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/evolucao")({
  head: () => pageHead("Evolução", "Peso, medidas, fotos e frequência de treinos no FitTrack."),
  component: EvolutionPage,
});

type MetricKey = "weight_kg" | "body_fat_pct" | "chest_cm" | "waist_cm" | "arm_cm" | "thigh_cm";
const METRICS: { key: MetricKey; label: string; unit: string }[] = [
  { key: "weight_kg", label: "Peso", unit: "kg" },
  { key: "body_fat_pct", label: "% Gordura", unit: "%" },
  { key: "chest_cm", label: "Peito", unit: "cm" },
  { key: "waist_cm", label: "Cintura", unit: "cm" },
  { key: "arm_cm", label: "Braço", unit: "cm" },
  { key: "thigh_cm", label: "Coxa", unit: "cm" },
];

const tooltipStyle = {
  background: "#18181b",
  border: "1px solid rgba(255,255,255,0.1)",
  borderRadius: 12,
  color: "#fafafa",
  fontSize: 12,
};
const fmtDate = (d: string, pattern = "dd/MM") => format(parseISO(d), pattern, { locale: ptBR });

function EvolutionPage() {
  const { user } = useAuth();
  const userId = user?.id ?? "";
  const { data: metrics = [], isLoading } = useQuery({
    ...bodyMetricsQuery(userId),
    enabled: !!user,
  });
  const [adding, setAdding] = useState(false);

  const kpis = useMemo(() => {
    const weights = metrics.filter((m) => m.weight_kg !== null);
    const latestW = weights[weights.length - 1]?.weight_kg ?? null;
    const prevW = weights[weights.length - 2]?.weight_kg ?? null;
    const diffW =
      latestW !== null && prevW !== null ? Math.round((latestW - prevW) * 10) / 10 : null;

    const fats = metrics.filter((m) => m.body_fat_pct !== null);
    const latestFat = fats[fats.length - 1]?.body_fat_pct ?? null;
    const prevFat = fats[fats.length - 2]?.body_fat_pct ?? null;
    const diffFat =
      latestFat !== null && prevFat !== null ? Math.round((latestFat - prevFat) * 10) / 10 : null;

    return { latestW, diffW, latestFat, diffFat };
  }, [metrics]);

  return (
    <div className="ft-screen">
      <PageHeader
        eyebrow="ACOMPANHAMENTO FÍSICO"
        title="Sua evolução"
        action={
          <button
            type="button"
            onClick={() => setAdding(true)}
            aria-label="Novo registro"
            className="grid h-12 w-12 place-items-center rounded-[16px] bg-emerald-500 text-[#052e22] shadow-[0_8px_20px_rgba(16,185,129,0.22)] transition-transform active:scale-95"
          >
            <Plus className="h-5 w-5" strokeWidth={2.4} />
          </button>
        }
      />

      <div className="px-[18px] pb-4 pt-1 lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-4 lg:px-0">
        {isLoading && (
          <Loader2 className="mx-auto mt-10 animate-spin text-emerald-400 lg:col-span-full" />
        )}

        <div className="space-y-3">
          {/* KPIs Topo (Peso Atual & Gordura Corporal) */}
          {!isLoading && (
            <div className="grid grid-cols-2 gap-3">
              <article className="ft-card p-4">
                <span className="block text-[9px] font-bold uppercase tracking-[0.09em] text-zinc-500">
                  PESO ATUAL
                </span>
                <strong className="my-1.5 block text-[24px] font-bold tracking-[-0.04em] tabular-nums">
                  {kpis.latestW !== null ? kpis.latestW.toFixed(1).replace(".", ",") : "—"}
                  {kpis.latestW !== null && (
                    <small className="ml-1 text-xs font-medium text-zinc-500">kg</small>
                  )}
                </strong>
                <p className="text-[10px] font-semibold text-emerald-400">
                  {kpis.diffW === null
                    ? "Registre para comparar"
                    : kpis.diffW === 0
                      ? "Estável"
                      : `${kpis.diffW > 0 ? "↑" : "↓"} ${Math.abs(kpis.diffW).toFixed(1).replace(".", ",")} kg`}
                </p>
              </article>

              <article className="ft-card p-4">
                <span className="block text-[9px] font-bold uppercase tracking-[0.09em] text-zinc-500">
                  GORDURA CORPORAL
                </span>
                <strong className="my-1.5 block text-[24px] font-bold tracking-[-0.04em] tabular-nums">
                  {kpis.latestFat !== null ? kpis.latestFat.toFixed(1).replace(".", ",") : "—"}
                  {kpis.latestFat !== null && (
                    <small className="ml-1 text-xs font-medium text-zinc-500">%</small>
                  )}
                </strong>
                <p className="text-[10px] font-semibold text-emerald-400">
                  {kpis.diffFat === null
                    ? "Opcional no registro"
                    : kpis.diffFat === 0
                      ? "Estável"
                      : `${kpis.diffFat > 0 ? "↑" : "↓"} ${Math.abs(kpis.diffFat).toFixed(1).replace(".", ",")}%`}
                </p>
              </article>
            </div>
          )}

          {user && <ExerciseProgressSection userId={user.id} />}
          {!isLoading && <MetricChart metrics={metrics} />}
          {user && <FrequencyChart userId={user.id} />}
        </div>

        <div className="mt-3 space-y-3 lg:mt-0">
          {user && <TrainingCalendar userId={user.id} />}
          {!isLoading && <PhotoCompare metrics={metrics} />}
          {!isLoading && <History metrics={metrics} />}
        </div>
      </div>

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent className="max-h-[90vh] max-w-[410px] overflow-y-auto rounded-[22px] border-white/[0.08] bg-[#121215]">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold tracking-[-0.03em]">
              Novo registro
            </DialogTitle>
          </DialogHeader>
          {adding && <MetricForm onDone={() => setAdding(false)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MetricChart({ metrics }: { metrics: BodyMetric[] }) {
  const [key, setKey] = useState<MetricKey>("weight_kg");
  const meta = METRICS.find((m) => m.key === key) ?? METRICS[0]!;
  const data = useMemo(
    () =>
      metrics
        .filter((m) => m[key] !== null)
        .map((m) => ({ date: fmtDate(m.recorded_at), value: m[key] })),
    [metrics, key],
  );

  const delta = useMemo(() => {
    if (data.length < 2) return null;
    const first = Number(data[0]!.value);
    const last = Number(data[data.length - 1]!.value);
    const diff = Math.round((last - first) * 10) / 10;
    return `${diff > 0 ? "+" : ""}${diff.toFixed(1).replace(".", ",")} ${meta.unit}`;
  }, [data, meta.unit]);

  return (
    <section className="ft-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <span className="block text-[9px] font-bold uppercase tracking-[0.09em] text-zinc-500">
            PROGRESSÃO DE {meta.label.toUpperCase()}
          </span>
          <strong className="mt-0.5 block text-base font-bold tracking-[-0.02em] tabular-nums">
            {delta ?? meta.label}
          </strong>
        </div>
        <span className="flex items-center gap-1.5 text-[10px] font-semibold text-zinc-400">
          <i className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#10b981]" />
          {meta.label}
        </span>
      </div>

      <div className="-mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {METRICS.map((m) => (
          <button
            key={m.key}
            type="button"
            onClick={() => setKey(m.key)}
            className={cn(
              "min-h-9 shrink-0 rounded-[11px] border px-3 text-[11px] font-semibold transition-colors",
              key === m.key
                ? "border-emerald-400 bg-emerald-400 font-bold text-[#052e22]"
                : "border-white/[0.08] bg-[#18181b] text-zinc-400",
            )}
          >
            {m.label}
          </button>
        ))}
      </div>

      {data.length < 2 ? (
        <p className="py-8 text-center text-xs text-zinc-500">
          {data.length === 0 ? "Sem registros de " : "Registre mais uma vez para ver o gráfico de "}
          {meta.label.toLowerCase()}.
        </p>
      ) : (
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
              <defs>
                <linearGradient id="ftArea" x1="0" y1="0" x2="0" y2="1">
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
                formatter={(v) => [`${v} ${meta.unit}`, meta.label]}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke="#34d399"
                strokeWidth={2.5}
                fill="url(#ftArea)"
                dot={{ r: 3.5, fill: "#09090b", stroke: "#34d399", strokeWidth: 2.5 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

function FrequencyChart({ userId }: { userId: string }) {
  const WEEKS = 8;
  const start = useMemo(
    () => startOfWeek(subWeeks(new Date(), WEEKS - 1), { weekStartsOn: 1 }),
    [],
  );
  const { data: logs = [] } = useQuery(workoutLogsQuery(userId, start.toISOString()));
  const data = useMemo(
    () =>
      Array.from({ length: WEEKS }, (_, i) => {
        const from = addDays(start, i * 7);
        const to = addDays(from, 7);
        const count = logs.filter((l) => {
          const d = new Date(l.completed_at);
          return d >= from && d < to;
        }).length;
        return { week: format(from, "dd/MM"), treinos: count };
      }),
    [logs, start],
  );
  const total = data.reduce((a, d) => a + d.treinos, 0);

  return (
    <section className="ft-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <span className="block text-[9px] font-bold uppercase tracking-[0.09em] text-zinc-500">
            FREQUÊNCIA SEMANAL
          </span>
          <strong className="mt-0.5 block text-base font-bold tracking-[-0.02em] tabular-nums">
            {total} {total === 1 ? "treino" : "treinos"}
          </strong>
        </div>
        <span className="rounded-[7px] bg-emerald-500/10 px-2 py-1 text-[9px] font-bold tracking-[0.06em] text-emerald-400">
          ÚLTIMAS {WEEKS} SEM
        </span>
      </div>
      <div className="h-36 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 6, bottom: 0, left: -28 }}>
            <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
            <XAxis
              dataKey="week"
              stroke="#52525b"
              fontSize={10}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              allowDecimals={false}
              stroke="#52525b"
              fontSize={10}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              cursor={{ fill: "rgba(255,255,255,0.03)" }}
              formatter={(v) => [`${v}`, "Treinos"]}
              labelFormatter={(l) => `Semana de ${l}`}
            />
            <Bar dataKey="treinos" fill="#34d399" radius={[6, 6, 3, 3]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

function PhotoCompare({ metrics }: { metrics: BodyMetric[] }) {
  const withPhotos = useMemo(
    () => metrics.filter((m) => m.photo_front_url || m.photo_side_url),
    [metrics],
  );
  const [aId, setAId] = useState<string>("");
  const [bId, setBId] = useState<string>("");
  const [angle, setAngle] = useState<"front" | "side">("front");

  useEffect(() => {
    if (withPhotos.length >= 2) {
      setAId((v) => v || withPhotos[0]!.id);
      setBId((v) => v || withPhotos[withPhotos.length - 1]!.id);
    }
  }, [withPhotos]);

  const a = withPhotos.find((m) => m.id === aId);
  const b = withPhotos.find((m) => m.id === bId);
  const pathOf = (m?: BodyMetric) =>
    (angle === "front" ? m?.photo_front_url : m?.photo_side_url) ?? null;
  const paths = [pathOf(a), pathOf(b)].filter((p): p is string => !!p);
  const { data: urls = {}, isFetching } = useQuery({
    queryKey: ["photo-urls", paths.join("|")],
    queryFn: () => signedPhotoUrls(paths),
    enabled: paths.length > 0,
    staleTime: 50 * 60 * 1000,
  });

  if (withPhotos.length < 2) {
    return (
      <section className="ft-card p-4">
        <span className="block text-[9px] font-bold uppercase tracking-[0.09em] text-zinc-500">
          COMPARAÇÃO
        </span>
        <strong className="mt-0.5 block text-base font-bold">Antes & depois</strong>
        <p className="py-6 text-center text-xs text-zinc-500">
          Registre fotos em duas datas diferentes para comparar lado a lado.
        </p>
      </section>
    );
  }

  const options = withPhotos.map((m) => (
    <SelectItem key={m.id} value={m.id}>
      {fmtDate(m.recorded_at, "dd/MM/yyyy")}
    </SelectItem>
  ));

  return (
    <section className="ft-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <span className="block text-[9px] font-bold uppercase tracking-[0.09em] text-zinc-500">
            COMPARAÇÃO
          </span>
          <strong className="mt-0.5 block text-base font-bold">Antes & depois</strong>
        </div>
        <div className="grid grid-cols-2 gap-1 rounded-[11px] bg-[#18181b] p-1">
          {(["front", "side"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setAngle(k)}
              className={cn(
                "min-h-8 rounded-[8px] px-2.5 text-[11px] font-semibold transition-colors",
                angle === k
                  ? "bg-emerald-400 font-bold text-[#052e22]"
                  : "text-zinc-400 hover:text-foreground",
              )}
            >
              {k === "front" ? "Frente" : "Lado"}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {(
          [
            [aId, setAId, a],
            [bId, setBId, b],
          ] as const
        ).map(([id, setId, m], i) => {
          const path = pathOf(m);
          const url = path ? urls[path] : undefined;
          return (
            <div key={i} className="space-y-2">
              <Select value={id} onValueChange={setId}>
                <SelectTrigger className="h-10 rounded-[11px] border-white/[0.08] bg-[#18181b] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>{options}</SelectContent>
              </Select>
              <div className="relative flex aspect-[3/4] items-center justify-center overflow-hidden rounded-[14px] bg-[#18181b] text-center text-[11px] text-zinc-500">
                {url ? (
                  <>
                    <img
                      src={url}
                      alt={`Foto ${angle === "front" ? "de frente" : "de lado"} em ${m ? fmtDate(m.recorded_at, "dd/MM/yyyy") : ""}`}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                    {m && (
                      <span className="absolute bottom-2 left-2 rounded-[7px] bg-[#09090b]/75 px-2 py-1 text-[9px] font-bold uppercase text-white backdrop-blur-md">
                        {fmtDate(m.recorded_at, "dd MMM")}
                      </span>
                    )}
                  </>
                ) : path && isFetching ? (
                  <Loader2 className="animate-spin text-emerald-400" />
                ) : (
                  <span className="px-3">Sem foto neste ângulo</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function History({ metrics }: { metrics: BodyMetric[] }) {
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: async (m: BodyMetric) => {
      const files = [m.photo_front_url, m.photo_side_url].filter((p): p is string => !!p);
      if (files.length) await supabase.storage.from(PHOTO_BUCKET).remove(files);
      const { error } = await supabase.from("body_metrics").delete().eq("id", m.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["body_metrics"] });
      toast.success("Registro excluído");
    },
    onError: (e) => toast.error(errorMessage(e, "Erro ao excluir")),
  });

  if (metrics.length === 0) {
    return (
      <div className="ft-card border-dashed p-8 text-center">
        <p className="text-sm font-bold">Nenhum registro ainda</p>
        <p className="mt-1 text-xs text-zinc-500">
          Toque no + acima para registrar peso, medidas e fotos.
        </p>
      </div>
    );
  }

  return (
    <section className="ft-card p-4">
      <span className="block text-[9px] font-bold uppercase tracking-[0.09em] text-zinc-500">
        REGISTROS SALVOS
      </span>
      <h2 className="mb-2 mt-0.5 text-base font-bold">Histórico</h2>
      <ul className="divide-y divide-white/[0.08]">
        {[...metrics].reverse().map((m) => (
          <li key={m.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2.5">
            <div className="min-w-0 text-xs">
              <p className="font-bold text-foreground">{fmtDate(m.recorded_at, "dd/MM/yyyy")}</p>
              <p className="mt-0.5 truncate tabular-nums text-zinc-400">
                {[
                  m.weight_kg !== null && `${m.weight_kg} kg`,
                  m.body_fat_pct !== null && `${m.body_fat_pct}%`,
                  (m.photo_front_url || m.photo_side_url) && "Foto anexada",
                ]
                  .filter(Boolean)
                  .join(" · ") || "—"}
              </p>
            </div>
            <Button
              size="icon"
              variant="ghost"
              className="h-11 w-11 text-zinc-500 hover:text-rose-400"
              aria-label="Excluir registro"
              disabled={remove.isPending}
              onClick={() => {
                if (confirm("Excluir este registro e suas fotos?")) remove.mutate(m);
              }}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const parseNum = (s: string) => (s.trim() === "" ? null : Number(s.replace(",", ".")));

function PhotoField({
  label,
  file,
  onChange,
}: {
  label: string;
  file: File | null;
  onChange: (f: File | null) => void;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function pick(f: File | null) {
    if (!f) return onChange(null);
    if (!PHOTO_TYPES.includes(f.type)) return void toast.error("Use uma foto .jpg, .png ou .webp");
    if (f.size > MAX_UPLOAD_BYTES) return void toast.error("A foto passa de 10 MB");
    onChange(f);
  }

  return (
    <label className="flex aspect-[3/4] cursor-pointer flex-col items-center justify-center gap-1.5 overflow-hidden rounded-[14px] border border-dashed border-white/15 bg-[#18181b] text-xs font-medium text-zinc-400 transition-colors hover:border-emerald-500/40">
      {preview ? (
        <img src={preview} alt={label} className="h-full w-full object-cover" />
      ) : (
        <>
          <Camera className="h-6 w-6 text-emerald-400" /> {label}
        </>
      )}
      <input
        type="file"
        accept={PHOTO_TYPES.join(",")}
        className="hidden"
        onChange={(e) => pick(e.target.files?.[0] ?? null)}
      />
    </label>
  );
}

function MetricForm({ onDone }: { onDone: () => void }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [vals, setVals] = useState<Record<MetricKey, string>>({
    weight_kg: "",
    body_fat_pct: "",
    chest_cm: "",
    waist_cm: "",
    arm_cm: "",
    thigh_cm: "",
  });
  const [notes, setNotes] = useState("");
  const [front, setFront] = useState<File | null>(null);
  const [side, setSide] = useState<File | null>(null);

  const save = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sessão expirada");
      const nums = Object.fromEntries(METRICS.map((m) => [m.key, parseNum(vals[m.key])])) as Record<
        MetricKey,
        number | null
      >;
      if (Object.values(nums).some((n) => n !== null && (Number.isNaN(n) || n < 0)))
        throw new Error("Confira os números digitados");
      const uploaded: string[] = [];
      try {
        const up = async (file: File | null, tag: string) => {
          if (!file) return null;
          const path = await uploadFile(
            PHOTO_BUCKET,
            `${user.id}/${date}-${tag}-${Date.now()}.${fileExt(file)}`,
            file,
          );
          uploaded.push(path);
          return path;
        };
        const photo_front_url = await up(front, "frente");
        const photo_side_url = await up(side, "lado");
        const { error } = await supabase.from("body_metrics").insert({
          user_id: user.id,
          recorded_at: date,
          ...nums,
          photo_front_url,
          photo_side_url,
          notes: notes.trim() || null,
        });
        if (error) throw error;
      } catch (e) {
        if (uploaded.length) await supabase.storage.from(PHOTO_BUCKET).remove(uploaded);
        throw e;
      }
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["body_metrics"] });
      toast.success("Registro salvo");
      onDone();
    },
    onError: (e) => toast.error(errorMessage(e, "Erro ao salvar")),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }
  const hasData = METRICS.some((m) => vals[m.key].trim() !== "") || front || side;

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="m-date" className="text-xs font-semibold text-zinc-400">
          Data
        </Label>
        <Input
          id="m-date"
          type="date"
          required
          max={format(new Date(), "yyyy-MM-dd")}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="h-11 rounded-[13px] border-white/[0.08] bg-[#1b1b1f]"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        {METRICS.map((m) => (
          <div key={m.key} className="space-y-1.5">
            <Label htmlFor={`m-${m.key}`} className="text-xs font-semibold text-zinc-400">
              {m.label} ({m.unit})
            </Label>
            <Input
              id={`m-${m.key}`}
              inputMode="decimal"
              value={vals[m.key]}
              onChange={(e) => setVals({ ...vals, [m.key]: e.target.value })}
              className="h-11 rounded-[13px] border-white/[0.08] bg-[#1b1b1f] tabular-nums"
            />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <PhotoField label="Foto de frente" file={front} onChange={setFront} />
        <PhotoField label="Foto de lado" file={side} onChange={setSide} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="m-notes" className="text-xs font-semibold text-zinc-400">
          Observações
        </Label>
        <Textarea
          id="m-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="rounded-[13px] border-white/[0.08] bg-[#1b1b1f]"
        />
      </div>
      <Button
        type="submit"
        className="ft-cta h-12 w-full rounded-[15px] text-sm hover:bg-emerald-400"
        disabled={save.isPending || !hasData}
      >
        {save.isPending && <Loader2 className="animate-spin" />} Salvar registro
      </Button>
    </form>
  );
}
