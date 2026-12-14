import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ChevronRight, Globe, Loader2, Lock, Plus, Search, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/page-header";
import { ExerciseMedia } from "@/components/app/media";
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
import { exercisesQuery, fileExt, profileQuery, uploadFile } from "@/lib/queries";
import { EXERCISE_BUCKET, supabase } from "@/lib/supabase";
import {
  MAX_UPLOAD_BYTES,
  MUSCLE_GROUPS,
  isCardioGroup,
  muscleGroupOptions,
  type Exercise,
  type MediaType,
} from "@/lib/types";
import { useAuth } from "@/lib/auth";
import { pageHead } from "@/lib/head";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/exercicios")({
  head: () => pageHead("Exercícios", "Biblioteca de exercícios públicos e pessoais."),
  component: ExercisesPage,
});

function ExercisesPage() {
  const { user } = useAuth();
  const { data = [], isLoading, error } = useQuery(exercisesQuery());
  const { data: profile } = useQuery({
    ...profileQuery(user?.id ?? ""),
    enabled: !!user?.id,
  });
  const isAdmin = profile?.role === "admin";

  const [search, setSearch] = useState("");
  const [group, setGroup] = useState<string | null>(null);
  const [editing, setEditing] = useState<Exercise | "new" | null>(null);

  const groups = useMemo(() => {
    const used = new Set(data.map((e) => e.muscle_group));
    return muscleGroupOptions(used).filter((g) => used.has(g));
  }, [data]);

  const filtered = useMemo(
    () =>
      data.filter(
        (e) =>
          (!group || e.muscle_group === group) &&
          e.name.toLowerCase().includes(search.toLowerCase()),
      ),
    [data, group, search],
  );

  return (
    <div className="ft-screen">
      <PageHeader
        eyebrow="BIBLIOTECA DE EXERCÍCIOS"
        title="Exercícios"
        action={
          <button
            type="button"
            onClick={() => setEditing("new")}
            aria-label="Novo exercício"
            className="grid h-12 w-12 place-items-center rounded-[16px] bg-emerald-500 text-[#052e22] shadow-[0_8px_20px_rgba(16,185,129,0.22)] transition-transform active:scale-95"
          >
            <Plus className="h-5 w-5" strokeWidth={2.4} />
          </button>
        }
      />

      <div className="px-[18px] pt-1 lg:px-0">
        {/* Busca */}
        <label className="flex h-[52px] items-center gap-2.5 rounded-[16px] border lg:max-w-md border-white/[0.08] bg-[#121215] px-4 text-zinc-500 focus-within:border-emerald-500/50">
          <Search className="h-[18px] w-[18px] shrink-0" />
          <input
            placeholder="Buscar exercício"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full border-0 bg-transparent text-[13px] text-foreground outline-hidden placeholder:text-zinc-500"
          />
        </label>

        {/* Filtros por Grupo Muscular */}
        <div className="-mx-[18px] mt-3.5 flex gap-2 overflow-x-auto px-[18px] pb-1.5 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {[null, ...groups].map((g) => (
            <button
              key={g ?? "all"}
              type="button"
              onClick={() => setGroup(g)}
              className={cn(
                "min-h-[39px] shrink-0 rounded-[13px] border px-4 text-[11px] font-semibold transition-colors",
                group === g
                  ? "border-emerald-400 bg-emerald-400 font-bold text-[#052e22]"
                  : "border-white/[0.08] bg-[#121215] text-zinc-400 hover:text-foreground",
              )}
            >
              {g ?? "Todos"}
            </button>
          ))}
        </div>

        <div className="flex h-11 items-center justify-between text-[11px] text-zinc-500">
          <span className="tabular-nums">
            {filtered.length} {filtered.length === 1 ? "exercício" : "exercícios"}
          </span>
          {group && (
            <button
              type="button"
              onClick={() => setGroup(null)}
              className="font-semibold text-emerald-400"
            >
              Limpar filtro
            </button>
          )}
        </div>

        {/* Grid 2 Colunas */}
        <div className="grid grid-cols-2 gap-3 pb-4 lg:grid-cols-4 lg:gap-4 xl:grid-cols-5">
          {isLoading && (
            <Loader2 className="col-span-full mx-auto mt-10 animate-spin text-emerald-400" />
          )}
          {error && (
            <p className="col-span-full text-sm text-rose-400">Erro ao carregar exercícios.</p>
          )}
          {!isLoading && filtered.length === 0 && (
            <p className="col-span-full mt-10 text-center text-xs text-zinc-500">
              Nenhum exercício encontrado.
            </p>
          )}
          {filtered.map((ex, index) => (
            <button
              key={ex.id}
              type="button"
              onClick={() => setEditing(ex)}
              className="group relative overflow-hidden rounded-[18px] border border-white/[0.08] bg-[#121215] text-left transition-transform active:scale-[0.985]"
            >
              <div className="relative h-[116px] w-full overflow-hidden bg-[#0c0c0e] lg:h-[140px]">
                <ExerciseMedia url={ex.media_url} type={ex.media_type} className="h-full w-full" />
                {!ex.is_public && (
                  <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-[7px] bg-[#09090b]/85 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-zinc-300 backdrop-blur-md">
                    <Lock className="h-2.5 w-2.5 text-emerald-400" /> Pessoal
                  </span>
                )}
              </div>
              <div className="min-h-[68px] py-3 pl-3 pr-8">
                <p className="mb-1 text-[9px] font-bold uppercase tracking-[0.09em] text-emerald-400">
                  <span className="tabular-nums text-zinc-600">
                    {String(index + 1).padStart(2, "0")}
                  </span>{" "}
                  {ex.muscle_group}
                </p>
                <h3 className="line-clamp-2 text-[13px] font-bold leading-snug text-foreground">
                  {ex.name}
                </h3>
              </div>
              <span className="absolute bottom-2.5 right-2.5 grid h-7 w-7 place-items-center rounded-[9px] bg-[#1f1f23] text-zinc-400 transition-colors group-hover:text-emerald-400">
                <ChevronRight className="h-4 w-4" />
              </span>
            </button>
          ))}
        </div>
      </div>

      <ExerciseDialog value={editing} isAdmin={isAdmin} onClose={() => setEditing(null)} />
    </div>
  );
}

function ExerciseDialog({
  value,
  isAdmin,
  onClose,
}: {
  value: Exercise | "new" | null;
  isAdmin: boolean;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const open = value !== null;
  const current = value === "new" || value === null ? null : value;
  const isOwner = !!current && current.user_id === user?.id;
  const canEdit = !current || isOwner || (isAdmin && current.is_public);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-[410px] overflow-y-auto rounded-[22px] border-white/[0.08] bg-[#121215]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-bold tracking-[-0.03em]">
            <span>
              {!current ? "Novo exercício" : canEdit ? "Editar exercício" : current.name}
            </span>
            {current && !isOwner && isAdmin && (
              <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-400">
                Admin
              </span>
            )}
          </DialogTitle>
        </DialogHeader>
        {open &&
          (canEdit ? (
            <ExerciseForm
              key={current?.id ?? "new"}
              exercise={current}
              isAdmin={isAdmin}
              onDone={onClose}
            />
          ) : (
            <ExerciseReadOnly exercise={current} />
          ))}
      </DialogContent>
    </Dialog>
  );
}

function ExerciseReadOnly({ exercise }: { exercise: Exercise }) {
  return (
    <div className="space-y-4">
      {exercise.media_url && (
        <div className="flex items-center justify-center overflow-hidden rounded-[14px] bg-[#0c0c0e]">
          <ExerciseMedia
            url={exercise.media_url}
            type={exercise.media_type}
            natural
            className="max-h-[38svh]"
          />
        </div>
      )}
      <div className="space-y-1">
        <p className="text-[10px] font-bold uppercase tracking-[0.09em] text-emerald-400">
          {exercise.muscle_group}
        </p>
        {exercise.notes ? (
          <p className="whitespace-pre-line text-xs leading-relaxed text-zinc-300">
            {exercise.notes}
          </p>
        ) : (
          <p className="text-xs text-zinc-500">Sem observações técnicas cadastradas.</p>
        )}
      </div>
      <p className="text-[11px] text-zinc-500">
        Exercício público — disponível para adicionar nas suas fichas de treino.
      </p>
    </div>
  );
}

const ACCEPTED = ["image/gif", "image/jpeg", "image/png", "image/webp"];

function ExerciseForm({
  exercise,
  isAdmin,
  onDone,
}: {
  exercise: Exercise | null;
  isAdmin: boolean;
  onDone: () => void;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [name, setName] = useState(exercise?.name ?? "");
  const [muscle, setMuscle] = useState(exercise?.muscle_group ?? MUSCLE_GROUPS[0] ?? "");
  const [notes, setNotes] = useState(exercise?.notes ?? "");
  const [isPublic, setIsPublic] = useState<boolean>(exercise ? exercise.is_public : isAdmin);
  const [file, setFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState(
    exercise?.media_type === "video_url" ? (exercise.media_url ?? "") : "",
  );

  const [filePreview, setFilePreview] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setFilePreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setFilePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const preview = filePreview ?? (videoUrl.trim() || exercise?.media_url) ?? null;
  const previewType = file
    ? "image"
    : videoUrl.trim()
      ? "video_url"
      : (exercise?.media_type ?? null);

  function pick(f: File | null) {
    if (!f) return setFile(null);
    if (!ACCEPTED.includes(f.type))
      return void toast.error("Use um arquivo .gif, .jpg, .png ou .webp");
    if (f.size > MAX_UPLOAD_BYTES) return void toast.error("O arquivo passa de 10 MB");
    setFile(f);
    setVideoUrl("");
  }

  const save = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sessão expirada");
      let media_url = exercise?.media_url ?? null;
      let media_type: MediaType | null = exercise?.media_type ?? null;
      if (file) {
        const path = await uploadFile(
          EXERCISE_BUCKET,
          `${user.id}/${Date.now()}.${fileExt(file)}`,
          file,
        );
        media_url = supabase.storage.from(EXERCISE_BUCKET).getPublicUrl(path).data.publicUrl;
        media_type = file.type === "image/gif" ? "gif" : "image";
      } else if (videoUrl.trim()) {
        media_url = videoUrl.trim();
        media_type = "video_url";
      } else if (exercise?.media_type === "video_url") {
        media_url = null;
        media_type = null;
      }
      const row = {
        name: name.trim(),
        muscle_group: muscle,
        notes: notes.trim() || null,
        media_url,
        media_type,
        is_public: isAdmin ? isPublic : false,
      };
      const { error } = exercise
        ? await supabase.from("exercises").update(row).eq("id", exercise.id)
        : await supabase.from("exercises").insert({ ...row, user_id: user.id });
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["exercises"] });
      toast.success("Exercício salvo");
      onDone();
    },
    onError: (e) => toast.error(errorMessage(e, "Erro ao salvar")),
  });

  const remove = useMutation({
    mutationFn: async () => {
      if (!exercise) return;
      const { error } = await supabase.from("exercises").delete().eq("id", exercise.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["exercises"] });
      await qc.invalidateQueries({ queryKey: ["workouts"] });
      toast.success("Exercício excluído");
      onDone();
    },
    onError: (e) => toast.error(errorMessage(e, "Erro ao excluir")),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  function confirmDelete() {
    if (confirm("Excluir este exercício? Ele também sai das fichas em que está.")) remove.mutate();
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="ex-name" className="text-xs font-semibold text-zinc-400">
          Nome
        </Label>
        <Input
          id="ex-name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="h-11 rounded-[13px] border-white/[0.08] bg-[#1b1b1f]"
        />
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs font-semibold text-zinc-400">Grupo muscular</Label>
        <Select value={muscle} onValueChange={setMuscle}>
          <SelectTrigger className="h-11 rounded-[13px] border-white/[0.08] bg-[#1b1b1f]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {muscleGroupOptions([exercise?.muscle_group]).map((g) => (
              <SelectItem key={g} value={g}>
                {g}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {isCardioGroup(muscle) && (
          <p className="text-[11px] leading-relaxed text-zinc-500">
            Cardio é feito por tempo: você define os minutos na ficha, sem séries, carga ou
            repetições.
          </p>
        )}
      </div>

      {isAdmin ? (
        <button
          type="button"
          role="switch"
          aria-checked={isPublic}
          onClick={() => setIsPublic((v) => !v)}
          className="flex w-full items-center justify-between rounded-[14px] border border-white/[0.08] bg-[#18181b] p-3 text-left transition-colors hover:border-emerald-500/40"
        >
          <div className="flex items-center gap-2.5">
            {isPublic ? (
              <Globe className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <Lock className="h-4 w-4 shrink-0 text-zinc-400" />
            )}
            <div>
              <p className="text-xs font-semibold text-foreground">
                {isPublic ? "Exercício público" : "Exercício pessoal"}
              </p>
              <p className="text-[11px] text-zinc-500">
                {isPublic
                  ? "Visível para todos os usuários do site."
                  : "Visível apenas para você e em fichas exportadas."}
              </p>
            </div>
          </div>
          <span
            className={cn(
              "inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors",
              isPublic ? "bg-emerald-500" : "bg-zinc-700",
            )}
          >
            <span
              className={cn(
                "h-5 w-5 rounded-full bg-white transition-transform",
                isPublic ? "translate-x-5" : "translate-x-0",
              )}
            />
          </span>
        </button>
      ) : (
        <p className="flex items-center gap-2 rounded-[13px] border border-white/[0.06] bg-[#18181b] px-3 py-2.5 text-[11px] text-zinc-400">
          <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span>Exercício pessoal: visível apenas para você e em fichas que você compartilhar.</span>
        </p>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="ex-notes" className="text-xs font-semibold text-zinc-400">
          Observações técnicas
        </Label>
        <Textarea
          id="ex-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="rounded-[13px] border-white/[0.08] bg-[#1b1b1f]"
        />
      </div>
      <div className="space-y-2">
        <Label className="text-xs font-semibold text-zinc-400">
          Mídia (GIF ou imagem, até 10 MB)
        </Label>
        {preview && (
          <div className="flex items-center justify-center overflow-hidden rounded-[14px] bg-[#0c0c0e]">
            <ExerciseMedia url={preview} type={previewType} natural className="max-h-[38svh]" />
          </div>
        )}
        <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-[14px] border border-dashed border-white/15 bg-[#18181b] p-3 transition-colors hover:border-emerald-500/40">
          <span className="flex items-center gap-2 truncate text-xs font-medium text-zinc-400">
            <Upload className="h-4 w-4 shrink-0 text-emerald-400" />
            <span className="truncate">{file ? file.name : "Escolher arquivo"}</span>
          </span>
          <input
            type="file"
            accept={ACCEPTED.join(",")}
            className="hidden"
            onChange={(e) => pick(e.target.files?.[0] ?? null)}
          />
        </label>
        <Input
          type="url"
          inputMode="url"
          placeholder="…ou cole o link de um vídeo curto"
          value={videoUrl}
          onChange={(e) => {
            setVideoUrl(e.target.value);
            if (e.target.value) setFile(null);
          }}
          className="h-11 rounded-[13px] border-white/[0.08] bg-[#1b1b1f]"
        />
      </div>
      <Button
        type="submit"
        className="ft-cta h-12 w-full rounded-[15px] text-sm hover:bg-emerald-400"
        disabled={save.isPending}
      >
        {save.isPending && <Loader2 className="animate-spin" />} Salvar
      </Button>
      {exercise && (
        <Button
          type="button"
          variant="ghost"
          className="h-11 w-full rounded-[13px] text-rose-400 hover:bg-rose-500/10"
          onClick={confirmDelete}
          disabled={remove.isPending}
        >
          <Trash2 className="h-4 w-4" /> Excluir exercício
        </Button>
      )}
    </form>
  );
}
