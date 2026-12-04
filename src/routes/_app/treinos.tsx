import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { ChevronDown, ChevronUp, Loader2, Pencil, Play, Plus, Share2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { exercisesQuery, workoutsQuery, type WorkoutWithItems } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/_app/treinos")({
  head: () => pageHead("Treinos", "Suas fichas de treino de musculação."),
  component: WorkoutsPage,
});

function WorkoutsPage() {
  const { user } = useAuth();
  const { data = [], isLoading } = useQuery({ ...workoutsQuery(user?.id ?? ""), enabled: !!user });
  const [editing, setEditing] = useState<WorkoutWithItems | "new" | null>(null);

  return (
    <>
      <PageHeader
        title="Treinos"
        subtitle="Suas fichas"
        action={<Button size="icon" className="rounded-full" onClick={() => setEditing("new")} aria-label="Nova ficha"><Plus /></Button>}
      />
      <div className="space-y-3 p-4">
        {isLoading && <Loader2 className="mx-auto mt-10 animate-spin text-primary" />}
        {!isLoading && data.length === 0 && (
          <div className="mt-10 rounded-2xl border border-dashed border-border p-8 text-center">
            <p className="font-semibold">Nenhuma ficha ainda</p>
            <p className="mt-1 text-sm text-muted-foreground">Crie sua primeira ficha de treino.</p>
            <Button className="mt-4" onClick={() => setEditing("new")}><Plus /> Nova ficha</Button>
          </div>
        )}
        {data.map((w) => (
          <article key={w.id} className="rounded-2xl border border-border bg-card p-4">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
              <div className="min-w-0">
                <h2 className="truncate font-display text-lg font-bold">{w.name}</h2>
                <p className="text-sm text-muted-foreground">{w.workout_exercises.length} exercícios</p>
              </div>
              <div className="flex shrink-0 gap-1">
                {w.share_code && (
                  <Button size="icon" variant="ghost" aria-label="Copiar código"
                    onClick={() => { void navigator.clipboard?.writeText(w.share_code ?? ""); toast.success(`Código ${w.share_code} copiado`); }}>
                    <Share2 />
                  </Button>
                )}
                <Button size="icon" variant="ghost" aria-label="Editar ficha" onClick={() => setEditing(w)}><Pencil /></Button>
              </div>
            </div>
            <ul className="mt-3 space-y-1.5">
              {w.workout_exercises.slice(0, 4).map((we) => (
                <li key={we.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 text-sm">
                  <span className="truncate">{we.exercises?.name ?? "Exercício"}</span>
                  <span className="shrink-0 text-muted-foreground">{we.sets}×{we.reps} · {we.rest_seconds}s</span>
                </li>
              ))}
              {w.workout_exercises.length > 4 && <li className="text-xs text-muted-foreground">+{w.workout_exercises.length - 4} mais</li>}
            </ul>
            <Button asChild className="mt-4 h-11 w-full font-semibold" disabled={w.workout_exercises.length === 0}>
              <Link to="/treino/$workoutId" params={{ workoutId: w.id }}><Play className="fill-current" /> Iniciar Treino</Link>
            </Button>
          </article>
        ))}
      </div>
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing === "new" ? "Nova ficha" : "Editar ficha"}</DialogTitle></DialogHeader>
          {editing !== null && (
            <WorkoutForm key={editing === "new" ? "new" : editing.id} workout={editing === "new" ? null : editing} onDone={() => setEditing(null)} />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

interface Row { exercise_id: string; sets: number; reps: number; rest_seconds: number }

function shareCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
}

function WorkoutForm({ workout, onDone }: { workout: WorkoutWithItems | null; onDone: () => void }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { data: exercises = [] } = useQuery(exercisesQuery());
  const [name, setName] = useState(workout?.name ?? "");
  const [rows, setRows] = useState<Row[]>(
    workout?.workout_exercises.map((we) => ({ exercise_id: we.exercise_id, sets: we.sets, reps: we.reps, rest_seconds: we.rest_seconds })) ?? [],
  );

  const update = (i: number, patch: Partial<Row>) => setRows((r) => r.map((row, idx) => (idx === i ? { ...row, ...patch } : row)));
  const move = (i: number, d: number) =>
    setRows((r) => {
      const n = [...r]; const a = n[i]; const b = n[i + d];
      if (!a || !b) return r;
      n[i] = b; n[i + d] = a; return n;
    });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["workouts"] });

  const save = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sessão expirada");
      let id = workout?.id;
      if (id) {
        const { error } = await supabase.from("workouts").update({ name }).eq("id", id);
        if (error) throw error;
        const del = await supabase.from("workout_exercises").delete().eq("workout_id", id);
        if (del.error) throw del.error;
      } else {
        const { data, error } = await supabase.from("workouts").insert({ name, user_id: user.id, share_code: shareCode() }).select("id").single();
        if (error) throw error;
        id = (data as { id: string }).id;
      }
      const items = rows.filter((r) => r.exercise_id).map((r, position) => ({ ...r, position, workout_id: id }));
      if (items.length) {
        const { error } = await supabase.from("workout_exercises").insert(items);
        if (error) throw error;
      }
    },
    onSuccess: async () => { await invalidate(); toast.success("Ficha salva"); onDone(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro ao salvar"),
  });

  const remove = useMutation({
    mutationFn: async () => {
      if (!workout) return;
      await supabase.from("workout_exercises").delete().eq("workout_id", workout.id);
      const { error } = await supabase.from("workouts").delete().eq("id", workout.id);
      if (error) throw error;
    },
    onSuccess: async () => { await invalidate(); toast.success("Ficha excluída"); onDone(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro ao excluir"),
  });

  function submit(e: FormEvent) { e.preventDefault(); save.mutate(); }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="w-name">Nome da ficha</Label>
        <Input id="w-name" required placeholder="Ex.: Treino A — Peito e Tríceps" value={name} onChange={(e) => setName(e.target.value)} className="h-11" />
      </div>
      <div className="space-y-3">
        {rows.map((row, i) => (
          <div key={i} className="space-y-2 rounded-xl border border-border bg-muted/30 p-3">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <Select value={row.exercise_id} onValueChange={(v) => update(i, { exercise_id: v })}>
                <SelectTrigger className="h-10 min-w-0"><SelectValue placeholder="Escolha o exercício" /></SelectTrigger>
                <SelectContent>
                  {exercises.map((ex) => <SelectItem key={ex.id} value={ex.id}>{ex.name} · {ex.muscle_group}</SelectItem>)}
                </SelectContent>
              </Select>
              <div className="flex shrink-0">
                <Button type="button" size="icon" variant="ghost" onClick={() => move(i, -1)} aria-label="Subir"><ChevronUp /></Button>
                <Button type="button" size="icon" variant="ghost" onClick={() => move(i, 1)} aria-label="Descer"><ChevronDown /></Button>
                <Button type="button" size="icon" variant="ghost" onClick={() => setRows((r) => r.filter((_, idx) => idx !== i))} aria-label="Remover"><Trash2 /></Button>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {([["sets", "Séries"], ["reps", "Reps"], ["rest_seconds", "Descanso (s)"]] as const).map(([k, label]) => (
                <label key={k} className="space-y-1 text-xs text-muted-foreground">
                  {label}
                  <Input type="number" inputMode="numeric" min={0} value={row[k]} onChange={(e) => update(i, { [k]: Number(e.target.value) })} className="h-10 text-foreground" />
                </label>
              ))}
            </div>
          </div>
        ))}
        <Button type="button" variant="secondary" className="w-full" onClick={() => setRows((r) => [...r, { exercise_id: "", sets: 3, reps: 10, rest_seconds: 60 }])}>
          <Plus /> Adicionar exercício
        </Button>
        {exercises.length === 0 && <p className="text-xs text-muted-foreground">Cadastre exercícios na aba Exercícios primeiro.</p>}
      </div>
      <Button type="submit" className="h-11 w-full" disabled={save.isPending}>
        {save.isPending && <Loader2 className="animate-spin" />} Salvar ficha
      </Button>
      {workout && (
        <Button type="button" variant="ghost" className="w-full text-destructive" onClick={() => remove.mutate()} disabled={remove.isPending}>
          <Trash2 /> Excluir ficha
        </Button>
      )}
    </form>
  );
}
