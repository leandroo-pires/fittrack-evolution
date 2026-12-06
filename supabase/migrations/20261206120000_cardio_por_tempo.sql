-- Cardio por tempo: duração-alvo na ficha e duração realizada no histórico.
-- Aplicar com: bun x supabase db push

alter table public.workout_exercises
  add column if not exists target_duration_seconds integer;

alter table public.workout_exercises
  drop constraint if exists workout_exercises_target_duration_check;
alter table public.workout_exercises
  add constraint workout_exercises_target_duration_check
  check (target_duration_seconds is null or target_duration_seconds between 1 and 86400);

alter table public.set_logs
  add column if not exists duration_seconds integer;

alter table public.set_logs
  drop constraint if exists set_logs_duration_check;
alter table public.set_logs
  add constraint set_logs_duration_check
  check (duration_seconds is null or duration_seconds between 1 and 86400);

-- Registros de cardio não têm carga/reps: o app envia 0 e usa duration_seconds.
alter table public.set_logs alter column weight_kg set default 0;
alter table public.set_logs alter column reps set default 0;

CREATE OR REPLACE FUNCTION public.save_workout (
  p_id          uuid,
  p_title       text,
  p_description text,
  p_items       jsonb
)
  RETURNS uuid
  LANGUAGE plpgsql
  SET search_path TO 'public'
  AS $function$
declare
  uid uuid := auth.uid();
  wid uuid := p_id;
begin
  if uid is null then raise exception 'Não autenticado'; end if;

  if wid is null then
    insert into public.workouts (user_id, title, description)
    values (uid, p_title, p_description)
    returning id into wid;
  else
    update public.workouts
       set title = p_title, description = p_description
     where id = wid;
    if not found then raise exception 'Ficha não encontrada'; end if;
    delete from public.workout_exercises where workout_id = wid;
  end if;

  insert into public.workout_exercises
    (workout_id, exercise_id, order_index, target_sets, target_reps, rest_seconds, target_duration_seconds)
  select
    wid,
    (t.i->>'exercise_id')::uuid,
    (t.ord - 1)::int,
    coalesce((t.i->>'target_sets')::int, 3),
    coalesce(t.i->>'target_reps', '8-12'),
    coalesce((t.i->>'rest_seconds')::int, 90),
    (t.i->>'target_duration_seconds')::int
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as t(i, ord);

  return wid;
end;
$function$;

CREATE OR REPLACE FUNCTION public.finish_workout (
  p_workout_id uuid,
  p_title      text,
  p_duration   integer,
  p_sets       jsonb
)
  RETURNS uuid
  LANGUAGE plpgsql
  SET search_path TO 'public'
  AS $function$
declare
  uid    uuid := auth.uid();
  log_id uuid;
begin
  if uid is null then raise exception 'Não autenticado'; end if;

  insert into public.workout_logs (user_id, workout_id, workout_title, duration_seconds)
  values (uid, p_workout_id, p_title, greatest(p_duration, 0))
  returning id into log_id;

  insert into public.set_logs (workout_log_id, exercise_id, set_number, weight_kg, reps, duration_seconds)
  select
    log_id,
    (s->>'exercise_id')::uuid,
    (s->>'set_number')::int,
    coalesce((s->>'weight_kg')::numeric, 0),
    coalesce((s->>'reps')::int, 0),
    (s->>'duration_seconds')::int
  from jsonb_array_elements(coalesce(p_sets, '[]'::jsonb)) s;

  return log_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.import_workout (
  p_code text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
declare
  uid    uuid := auth.uid();
  src    public.workouts;
  new_id uuid;
  r      record;
  new_ex uuid;
begin
  if uid is null then raise exception 'Não autenticado'; end if;

  select * into src from public.workouts where share_code = upper(trim(p_code));
  if not found then raise exception 'Código inválido'; end if;

  insert into public.workouts (user_id, title, description)
  values (
    uid,
    case when src.user_id = uid then src.title || ' (cópia)' else src.title end,
    src.description
  )
  returning id into new_id;

  for r in
    select we.exercise_id, we.order_index, we.target_sets, we.target_reps, we.rest_seconds,
           we.target_duration_seconds,
           e.name, e.muscle_group, e.notes, e.media_url, e.media_type
      from public.workout_exercises we
      join public.exercises e on e.id = we.exercise_id
     where we.workout_id = src.id
     order by we.order_index
  loop
    if src.user_id = uid then
      new_ex := r.exercise_id;
    else
      select id into new_ex from public.exercises
       where user_id = uid and name = r.name and muscle_group = r.muscle_group
       limit 1;

      if new_ex is null then
        insert into public.exercises (user_id, name, muscle_group, notes, media_url, media_type)
        values (uid, r.name, r.muscle_group, r.notes, r.media_url, r.media_type)
        returning id into new_ex;
      end if;
    end if;

    insert into public.workout_exercises
      (workout_id, exercise_id, order_index, target_sets, target_reps, rest_seconds, target_duration_seconds)
    values (new_id, new_ex, r.order_index, r.target_sets, r.target_reps, r.rest_seconds, r.target_duration_seconds);
  end loop;

  return new_id;
end;
$function$;
