-- Mídia dos exercícios importados por código:
--  1) ao importar, se o amigo já tinha um exercício com o mesmo nome/grupo SEM mídia, ele recebe a mídia;
--  2) cópias ficam vinculadas ao original (copied_from) e acompanham as trocas de mídia do original,
--     sem sobrescrever mídia que o amigo tenha personalizado.
-- Aplicar com: bun x supabase db push --remote

alter table public.exercises
  add column if not exists copied_from uuid references public.exercises(id) on delete set null;
create index if not exists exercises_copied_from_idx on public.exercises (copied_from);

-- Vincula cópias já existentes: mesma mídia de outro usuário, criada depois do original.
with pairs as (
  select distinct on (c.id) c.id as cid, s.id as sid
    from public.exercises c
    join public.exercises s
      on s.user_id <> c.user_id
     and s.media_url is not null
     and s.media_url = c.media_url
     and s.created_at <= c.created_at
   where c.copied_from is null
   order by c.id, s.created_at
)
update public.exercises e
   set copied_from = p.sid
  from pairs p
 where e.id = p.cid;

-- Quando o dono troca a mídia, as cópias que ainda usam a mídia antiga acompanham.
create or replace function public.propagate_exercise_media()
  returns trigger
  language plpgsql
  security definer
  set search_path to 'public'
  as $function$
begin
  if new.media_url is distinct from old.media_url
     or new.media_type is distinct from old.media_type then
    update public.exercises c
       set media_url = new.media_url,
           media_type = new.media_type
     where c.copied_from = new.id
       and c.media_url is not distinct from old.media_url;
  end if;
  return new;
end;
$function$;

revoke all on function public.propagate_exercise_media() from public, anon, authenticated;

drop trigger if exists exercises_propagate_media on public.exercises;
create trigger exercises_propagate_media
  after update of media_url, media_type on public.exercises
  for each row execute function public.propagate_exercise_media();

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
      -- 1) cópia que eu já tenho deste exercício
      select id into new_ex from public.exercises
       where user_id = uid and copied_from = r.exercise_id
       limit 1;

      -- 2) exercício meu com o mesmo nome e grupo
      if new_ex is null then
        select id into new_ex from public.exercises
         where user_id = uid
           and lower(trim(name)) = lower(trim(r.name))
           and muscle_group = r.muscle_group
         limit 1;
      end if;

      if new_ex is null then
        insert into public.exercises (user_id, name, muscle_group, notes, media_url, media_type, copied_from)
        values (uid, r.name, r.muscle_group, r.notes, r.media_url, r.media_type, r.exercise_id)
        returning id into new_ex;
      else
        -- Completa o que faltar, sem sobrescrever o que o amigo já tem.
        update public.exercises x
           set media_url  = coalesce(x.media_url, r.media_url),
               media_type = case when x.media_url is null then r.media_type else x.media_type end,
               notes      = coalesce(nullif(x.notes, ''), r.notes),
               copied_from = case
                               when x.media_url is null or x.media_url = r.media_url
                                 then coalesce(x.copied_from, r.exercise_id)
                               else x.copied_from
                             end
         where x.id = new_ex;
      end if;
    end if;

    insert into public.workout_exercises
      (workout_id, exercise_id, order_index, target_sets, target_reps, rest_seconds, target_duration_seconds)
    values (new_id, new_ex, r.order_index, r.target_sets, r.target_reps, r.rest_seconds, r.target_duration_seconds);
  end loop;

  return new_id;
end;
$function$;
