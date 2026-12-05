import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { addDays, format, parseISO, startOfWeek, subWeeks } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Camera, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/page-header";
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
  background: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: 12,
  color: "var(--foreground)",
  fontSize: 13,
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

  return (
    <>
      <PageHeader
        title="Evolução"
        subtitle="Medidas, fotos e frequência"
        action={
          <Button
            size="icon"
            className="h-11 w-11 rounded-full"
            onClick={() => setAdding(true)}
            aria-label="Novo registro"
          >
            <Plus />
          </Button>
        }
      />
      <div className="space-y-4 p-4">
        {isLoading && <Loader2 className="mx-auto mt-10 animate-spin text-primary" />}
        {!isLoading && <MetricChart metrics={metrics} />}
        {user && <FrequencyChart userId={user.id} />}
        {!isLoading && <PhotoCompare metrics={metrics} />}
        {!isLoading && <History metrics={metrics} />}
      </div>
      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Novo registro</DialogTitle>
          </DialogHeader>
          {adding && <MetricForm onDone={() => setAdding(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <h2 className="mb-3 font-display text-lg font-bold">{title}</h2>
      {children}
    </section>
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
  return (
    <Card title="Evolução corporal">
      <div className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1">
        {METRICS.map((m) => (
          <button
            key={m.key}
            onClick={() => setKey(m.key)}
            className={cn(
              "min-h-11 shrink-0 rounded-full border px-4 text-sm font-medium",
              key === m.key
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-background text-muted-foreground",
            )}
          >
            {m.label}
          </button>
        ))}
      </div>
      {data.length < 2 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          {data.length === 0 ? "Sem registros de " : "Registre mais uma vez para ver a linha de "}
          {meta.label.toLowerCase()}.
        </p>
      ) : (
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis dataKey="date" stroke="var(--muted-foreground)" fontSize={12} />
              <YAxis stroke="var(--muted-foreground)" fontSize={12} domain={["auto", "auto"]} />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(v) => [`${v} ${meta.unit}`, meta.label]}
              />
              <Line
                type="monotone"
                dataKey="value"
                stroke="var(--primary)"
                strokeWidth={3}
                dot={{ r: 4, fill: "var(--primary)" }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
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
    <Card title="Frequência de treinos">
      <p className="mb-2 text-sm text-muted-foreground">
        {total} treinos nas últimas {WEEKS} semanas
      </p>
      <div className="h-44 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 12, bottom: 0, left: -24 }}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="week" stroke="var(--muted-foreground)" fontSize={12} />
            <YAxis allowDecimals={false} stroke="var(--muted-foreground)" fontSize={12} />
            <Tooltip
              contentStyle={tooltipStyle}
              cursor={{ fill: "var(--muted)" }}
              formatter={(v) => [`${v}`, "Treinos"]}
              labelFormatter={(l) => `Semana de ${l}`}
            />
            <Bar dataKey="treinos" fill="var(--primary)" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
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

  // Padrão: primeira e última data com foto.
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
      <Card title="Comparar fotos">
        <p className="py-6 text-center text-sm text-muted-foreground">
          Registre fotos em duas datas diferentes para comparar lado a lado.
        </p>
      </Card>
    );
  }

  const options = withPhotos.map((m) => (
    <SelectItem key={m.id} value={m.id}>
      {fmtDate(m.recorded_at, "dd/MM/yyyy")}
    </SelectItem>
  ));
  return (
    <Card title="Comparar fotos">
      <div className="mb-3 grid grid-cols-2 gap-2 rounded-xl bg-muted p-1">
        {(["front", "side"] as const).map((k) => (
          <button
            key={k}
            onClick={() => setAngle(k)}
            className={cn(
              "min-h-11 rounded-lg text-sm font-medium",
              angle === k ? "bg-primary text-primary-foreground" : "text-muted-foreground",
            )}
          >
            {k === "front" ? "Frente" : "Lado"}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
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
                <SelectTrigger className="h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>{options}</SelectContent>
              </Select>
              <div className="flex aspect-[3/4] items-center justify-center overflow-hidden rounded-xl bg-muted text-xs text-muted-foreground">
                {url ? (
                  <img
                    src={url}
                    alt={`Foto ${angle === "front" ? "de frente" : "de lado"} em ${m ? fmtDate(m.recorded_at, "dd/MM/yyyy") : ""}`}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                ) : path && isFetching ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  "Sem foto neste ângulo"
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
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
      <div className="rounded-2xl border border-dashed border-border p-8 text-center">
        <p className="font-semibold">Nenhum registro ainda</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Toque no + para registrar peso, medidas e fotos.
        </p>
      </div>
    );
  }
  return (
    <Card title="Histórico">
      <ul className="divide-y divide-border">
        {[...metrics].reverse().map((m) => (
          <li key={m.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2">
            <div className="min-w-0 text-sm">
              <p className="font-semibold">{fmtDate(m.recorded_at, "dd/MM/yyyy")}</p>
              <p className="truncate text-muted-foreground">
                {[
                  m.weight_kg !== null && `${m.weight_kg} kg`,
                  m.body_fat_pct !== null && `${m.body_fat_pct}%`,
                  (m.photo_front_url || m.photo_side_url) && "📷",
                ]
                  .filter(Boolean)
                  .join(" · ") || "—"}
              </p>
            </div>
            <Button
              size="icon"
              variant="ghost"
              className="h-11 w-11"
              aria-label="Excluir registro"
              disabled={remove.isPending}
              onClick={() => {
                if (confirm("Excluir este registro e suas fotos?")) remove.mutate(m);
              }}
            >
              <Trash2 />
            </Button>
          </li>
        ))}
      </ul>
    </Card>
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
    <label className="flex aspect-[3/4] cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border border-dashed border-border bg-muted/40 text-xs text-muted-foreground">
      {preview ? (
        <img src={preview} alt={label} className="h-full w-full object-cover" />
      ) : (
        <>
          <Camera className="h-6 w-6" /> {label}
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
        <Label htmlFor="m-date">Data</Label>
        <Input
          id="m-date"
          type="date"
          required
          max={format(new Date(), "yyyy-MM-dd")}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="h-11"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        {METRICS.map((m) => (
          <div key={m.key} className="space-y-1.5">
            <Label htmlFor={`m-${m.key}`}>
              {m.label} ({m.unit})
            </Label>
            <Input
              id={`m-${m.key}`}
              inputMode="decimal"
              value={vals[m.key]}
              onChange={(e) => setVals({ ...vals, [m.key]: e.target.value })}
              className="h-11"
            />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <PhotoField label="Foto de frente" file={front} onChange={setFront} />
        <PhotoField label="Foto de lado" file={side} onChange={setSide} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="m-notes">Observações</Label>
        <Textarea id="m-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      <Button type="submit" className="h-12 w-full" disabled={save.isPending || !hasData}>
        {save.isPending && <Loader2 className="animate-spin" />} Salvar registro
      </Button>
    </form>
  );
}
