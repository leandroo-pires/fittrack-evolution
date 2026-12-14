-- Torna todos os exercícios (e suas mídias) visíveis e utilizáveis nas fichas de qualquer usuário autenticado.
-- Criação, edição e exclusão continuam restritas ao criador (user_id = auth.uid()).

-- 1. Política da tabela exercises: leitura pública para autenticados; escrita apenas para o dono
DROP POLICY IF EXISTS "exercises_own" ON public.exercises;

CREATE POLICY "exercises_select_all" ON public.exercises
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "exercises_insert_own" ON public.exercises
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "exercises_update_own" ON public.exercises
  FOR UPDATE
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "exercises_delete_own" ON public.exercises
  FOR DELETE
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- 2. Política da tabela workout_exercises: permite adicionar qualquer exercício existente na própria ficha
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
  );

-- 3. Storage exercise-media: leitura pública para autenticados verem GIFs/imagens de outros usuários
DROP POLICY IF EXISTS "exercise_media_select" ON storage.objects;

CREATE POLICY "exercise_media_select" ON storage.objects
  FOR SELECT
  TO authenticated
  USING (bucket_id = 'exercise-media'::text);