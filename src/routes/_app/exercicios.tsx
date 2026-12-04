import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState, type FormEvent } from "react";
import { Loader2, Pencil, Plus, Search, Upload } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/page-header";
import { ExerciseMedia } from "@/components/app/media";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { exercisesQuery, fileExt, uploadFile } from "@/lib/queries";
import { EXERCISE_BUCKET, supabase } from "@/lib/supabase";
import { MUSCLE_GROUPS, type Exercise } from "@/lib/types";
import { useAuth } from "@/lib/auth";
import { pageHead } from "@/lib/head";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/exercicios")({
  head: () => pageHead("Exercícios", "Sua biblioteca de exercícios por grupo muscular."),
  component: ExercisesPage,
});

function ExercisesPage() {
  const { data = [], isLoading, error } = useQuery(exercisesQuery());
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState<string | null>(null);
  const [editing, setEditing] = useState<Exercise | "new" | null>(null);

  const filtered = useMemo(
    () => data.filter((e) => (!group || e.muscle_group === group) && e.name.toLowerCase().includes(search.toLowerCase())),
    [data, group, search],
  );

  return (
    <>
      <PageHeader
        title="Exercícios"
        subtitle={`${data.length} cadastrados`}
        action={<Button size="icon" className="rounded-full" onClick={() => setEditing("new")} aria-label="Novo exercício"><Plus /></Button>}
      />
      <div className="space-y-3 px-4 pt-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Buscar por nome" value={search} onChange={(e) => setSearch(e.target.value)} className="h-11 bg-card pl-9" />
        </div>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {[null, ...MUSCLE_GROUPS].map((g) => (
            <button
              key={g ?? "all"}
              onClick={() => setGroup(g)}
              className={cn(
                "shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
                group === g ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground",
              )}
            >
              {g ?? "Todos"}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 p-4">
        {isLoading && <Loader2 className="col-span-2 mx-auto mt-10 animate-spin text-primary" />}
        {error && <p className="col-span-2 text-sm text-destructive">Erro ao carregar exercícios.</p>}
        {!isLoading && filtered.length === 0 && (
          <p className="col-span-2 mt-10 text-center text-sm text-muted-foreground">Nenhum exercício encontrado.</p>
        )}
        {filtered.map((ex) => (
          <button key={ex.id} onClick={() => setEditing(ex)} className="group overflow-hidden rounded-2xl border border-border bg-card text-left">
            <ExerciseMedia url={ex.media_url} type={ex.media_type} className="aspect-square w-full" />
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 p-3">
              <div className="min-w-0">
                <p className="truncate font-semibold">{ex.name}</p>
                <p className="truncate text-xs text-primary">{ex.muscle_group}</p>
              </div>
              <Pencil className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            </div>
          </button>
        ))}
      </div>
      <ExerciseDialog value={editing} onClose={() => setEditing(null)} />
    </>
  );
}

function ExerciseDialog({ value, onClose }: { value: Exercise | "new" | null; onClose: () => void }) {
  const open = value !== null;
  const current = value === "new" || value === null ? null : value;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{current ? "Editar exercício" : "Novo exercício"}</DialogTitle>
        </DialogHeader>
        {open && <ExerciseForm key={current?.id ?? "new"} exercise={current} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function ExerciseForm({ exercise, onDone }: { exercise: Exercise | null; onDone: () => void }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [name, setName] = useState(exercise?.name ?? "");
  const [muscle, setMuscle] = useState(exercise?.muscle_group ?? MUSCLE_GROUPS[0] ?? "");
  const [notes, setNotes] = useState(exercise?.notes ?? "");
  const [file, setFile] = useState<File | null>(null);
  const preview = file ? URL.createObjectURL(file) : exercise?.media_url ?? null;
  const previewType = file ? file.type : exercise?.media_type ?? null;

  const save = useMutation({
    mutationFn: async () => {
      let media_url = exercise?.media_url ?? null;
      let media_type = exercise?.media_type ?? null;
      if (file && user) {
        const path = await uploadFile(EXERCISE_BUCKET, `${user.id}/${Date.now()}.${fileExt(file)}`, file);
        media_url = supabase.storage.from(EXERCISE_BUCKET).getPublicUrl(path).data.publicUrl;
        media_type = file.type === "image/gif" ? "gif" : file.type.startsWith("video") ? "video" : "image";
      }
      const row = { name, muscle_group: muscle, notes: notes || null, media_url, media_type };
      const { error } = exercise
        ? await supabase.from("exercises").update(row).eq("id", exercise.id)
        : await supabase.from("exercises").insert({ ...row, user_id: user?.id });
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["exercises"] });
      toast.success("Exercício salvo");
      onDone();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro ao salvar"),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="ex-name">Nome</Label>
        <Input id="ex-name" required value={name} onChange={(e) => setName(e.target.value)} className="h-11" />
      </div>
      <div className="space-y-1.5">
        <Label>Grupo muscular</Label>
        <Select value={muscle} onValueChange={setMuscle}>
          <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
          <SelectContent>
            {MUSCLE_GROUPS.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ex-notes">Observações</Label>
        <Textarea id="ex-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label>Mídia (GIF ou imagem)</Label>
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-border bg-muted/40 p-3">
          <ExerciseMedia url={preview} type={previewType} className="h-16 w-16 shrink-0 rounded-lg" />
          <span className="flex items-center gap-2 text-sm text-muted-foreground"><Upload className="h-4 w-4" /> {file ? file.name : "Escolher arquivo"}</span>
          <input type="file" accept="image/*,video/mp4" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
      </div>
      <Button type="submit" className="h-11 w-full" disabled={save.isPending}>
        {save.isPending && <Loader2 className="animate-spin" />} Salvar
      </Button>
    </form>
  );
}
