-- Adiciona flag is_public em exercises (padrão false = pessoal)
ALTER TABLE public.exercises
  ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_exercises_public ON public.exercises (is_public) WHERE is_public = true;

-- Marca como públicos os exercícios já criados por contas admin
UPDATE public.exercises
SET is_public = true
WHERE user_id IN (
  SELECT id FROM public.profiles WHERE role = 'admin'
);

-- Atualiza políticas de RLS de exercises
DROP POLICY IF EXISTS "exercises_select_all" ON public.exercises;
DROP POLICY IF EXISTS "exercises_own" ON public.exercises;
CREATE POLICY "exercises_select_public_or_own" ON public.exercises
  FOR SELECT
  TO authenticated
  USING (is_public = true OR user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "exercises_insert_own" ON public.exercises;
CREATE POLICY "exercises_insert_own_or_admin_public" ON public.exercises
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND (is_public = false OR public.is_admin())
  );

DROP POLICY IF EXISTS "exercises_update_own_or_admin" ON public.exercises;
DROP POLICY IF EXISTS "exercises_update_own" ON public.exercises;
CREATE POLICY "exercises_update_own_or_admin" ON public.exercises
  FOR UPDATE
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (is_public = true AND public.is_admin())
  )
  WITH CHECK (
    (user_id = (SELECT auth.uid()) OR (is_public = true AND public.is_admin()))
    AND (is_public = false OR public.is_admin())
  );

DROP POLICY IF EXISTS "exercises_delete_own_or_admin" ON public.exercises;
DROP POLICY IF EXISTS "exercises_delete_own" ON public.exercises;
CREATE POLICY "exercises_delete_own_or_admin" ON public.exercises
  FOR DELETE
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (is_public = true AND public.is_admin())
  );

-- Garante que cada usuário só adicione à ficha exercícios públicos ou seus próprios
DROP POLICY IF EXISTS "wex_own" ON public.workout_exercises;
CREATE POLICY "wex_own" ON public.workout_exercises
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.workouts w
      WHERE w.id = workout_exercises.workout_id
        AND w.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.workouts w
      WHERE w.id = workout_exercises.workout_id
        AND w.user_id = (SELECT auth.uid())
    )
    AND EXISTS (
      SELECT 1 FROM public.exercises e
      WHERE e.id = workout_exercises.exercise_id
        AND (e.is_public = true OR e.user_id = (SELECT auth.uid()))
    )
  );

-- Atualiza import_workout:
--   - Exercício público (ou já do usuário): reaproveita o mesmo ID.
--   - Exercício pessoal do autor da ficha: clona apenas para a biblioteca pessoal de quem importou.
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
           e.user_id as owner_id, e.is_public, e.name, e.muscle_group, e.notes, e.media_url, e.media_type
      from public.workout_exercises we
      join public.exercises e on e.id = we.exercise_id
     where we.workout_id = src.id
     order by we.order_index
  loop
    if r.is_public or r.owner_id = uid then
      new_ex := r.exercise_id;
    else
      select id into new_ex from public.exercises
       where user_id = uid and copied_from = r.exercise_id
       limit 1;

      if new_ex is null then
        select id into new_ex from public.exercises
         where user_id = uid
           and lower(trim(name)) = lower(trim(r.name))
           and muscle_group = r.muscle_group
         limit 1;
      end if;

      if new_ex is null then
        insert into public.exercises (user_id, name, muscle_group, notes, media_url, media_type, copied_from, is_public)
        values (uid, r.name, r.muscle_group, r.notes, r.media_url, r.media_type, r.exercise_id, false)
        returning id into new_ex;
      else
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
