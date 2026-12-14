-- 1. Mapeia cada exercício duplicado (mesmo nome normalizado + grupo muscular) para o registro canônico (mais antigo)
CREATE TEMP TABLE _ex_dedup AS
WITH ranked AS (
  SELECT
    id,
    FIRST_VALUE(id) OVER (
      PARTITION BY lower(trim(name)), muscle_group
      ORDER BY
        (copied_from IS NULL) DESC,
        (media_url IS NOT NULL) DESC,
        created_at ASC,
        id ASC
    ) AS canonical_id
  FROM public.exercises
)
SELECT id AS dup_id, canonical_id
FROM ranked
WHERE id <> canonical_id;

-- 2. Preserva mídia/notas no exercício canônico caso só uma das cópias tivesse
UPDATE public.exercises c
SET
  media_url  = COALESCE(c.media_url, sub.media_url),
  media_type = CASE WHEN c.media_url IS NULL THEN sub.media_type ELSE c.media_type END,
  notes      = COALESCE(NULLIF(c.notes, ''), sub.notes)
FROM (
  SELECT DISTINCT ON (d.canonical_id)
    d.canonical_id,
    e.media_url,
    e.media_type,
    e.notes
  FROM _ex_dedup d
  JOIN public.exercises e ON e.id = d.dup_id
  WHERE e.media_url IS NOT NULL OR NULLIF(e.notes, '') IS NOT NULL
  ORDER BY d.canonical_id, (e.media_url IS NOT NULL) DESC, e.created_at ASC
) sub
WHERE c.id = sub.canonical_id;

-- 3. Reaponta fichas (workout_exercises) e histórico (set_logs) para o exercício canônico
UPDATE public.workout_exercises we
SET exercise_id = d.canonical_id
FROM _ex_dedup d
WHERE we.exercise_id = d.dup_id;

UPDATE public.set_logs sl
SET exercise_id = d.canonical_id
FROM _ex_dedup d
WHERE sl.exercise_id = d.dup_id;

-- 4. Remove as cópias duplicadas (agora sem vínculos pendentes)
DELETE FROM public.exercises e
USING _ex_dedup d
WHERE e.id = d.dup_id;

DROP TABLE _ex_dedup;

-- 5. Atualiza import_workout para reutilizar o mesmo exercise_id sem clonar exercícios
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

  insert into public.workout_exercises
    (workout_id, exercise_id, order_index, target_sets, target_reps, rest_seconds, target_duration_seconds)
  select
    new_id,
    we.exercise_id,
    we.order_index,
    we.target_sets,
    we.target_reps,
    we.rest_seconds,
    we.target_duration_seconds
  from public.workout_exercises we
  where we.workout_id = src.id
  order by we.order_index;

  return new_id;
end;
$function$;
