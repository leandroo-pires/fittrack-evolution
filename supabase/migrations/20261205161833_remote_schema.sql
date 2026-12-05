SET local check_function_bodies = off;

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON SEQUENCES FROM "anon";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON FUNCTIONS FROM "anon";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON TABLES FROM "anon";

CREATE TABLE "public"."body_metrics" (
  "id"              uuid         NOT NULL DEFAULT gen_random_uuid(),
  "user_id"         uuid         NOT NULL,
  "recorded_at"     date         NOT NULL DEFAULT CURRENT_DATE,
  "weight_kg"       numeric(5,2),
  "body_fat_pct"    numeric(4,1),
  "chest_cm"        numeric(5,1),
  "waist_cm"        numeric(5,1),
  "arm_cm"          numeric(5,1),
  "thigh_cm"        numeric(5,1),
  "photo_front_url" text,
  "photo_side_url"  text,
  "notes"           text,
  CONSTRAINT "body_metrics_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."body_metrics"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."body_metrics" FROM "anon";

CREATE TABLE "public"."exercises" (
  "id"           uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "name"         text                     NOT NULL,
  "muscle_group" text                     NOT NULL,
  "notes"        text,
  "media_url"    text,
  "media_type"   text,
  "created_at"   timestamp with time zone DEFAULT now(),
  CONSTRAINT "exercises_media_type_check" CHECK ((media_type = ANY (ARRAY['image'::text, 'gif'::text, 'video_url'::text]))),
  CONSTRAINT "exercises_pkey" PRIMARY KEY (id),
  "user_id"      uuid                     NOT NULL DEFAULT auth.uid()
);

ALTER TABLE "public"."exercises"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."exercises" FROM "anon";

CREATE TABLE "public"."profiles" (
  "id"         uuid                     NOT NULL,
  "username"   text                     NOT NULL,
  "full_name"  text,
  "avatar_url" text,
  "created_at" timestamp with time zone DEFAULT now(),
  CONSTRAINT "profiles_pkey" PRIMARY KEY (id),
  CONSTRAINT "profiles_username_key" UNIQUE (username)
);

ALTER TABLE "public"."profiles"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."profiles" FROM "anon";

CREATE TABLE "public"."set_logs" (
  "id"             uuid         NOT NULL DEFAULT gen_random_uuid(),
  "workout_log_id" uuid         NOT NULL,
  "exercise_id"    uuid,
  "set_number"     integer      NOT NULL,
  "weight_kg"      numeric(5,2) NOT NULL,
  "reps"           integer      NOT NULL,
  CONSTRAINT "set_logs_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."set_logs"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."set_logs" FROM "anon";

CREATE TABLE "public"."workout_exercises" (
  "id"           uuid    NOT NULL DEFAULT gen_random_uuid(),
  "workout_id"   uuid    NOT NULL,
  "exercise_id"  uuid    NOT NULL,
  "order_index"  integer NOT NULL,
  "target_sets"  integer DEFAULT 3,
  "target_reps"  text    DEFAULT '8-12'::text,
  "rest_seconds" integer DEFAULT 90,
  CONSTRAINT "workout_exercises_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."workout_exercises"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."workout_exercises" FROM "anon";

CREATE TABLE "public"."workout_logs" (
  "id"               uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "user_id"          uuid                     NOT NULL,
  "workout_id"       uuid,
  "workout_title"    text                     NOT NULL,
  "duration_seconds" integer                  NOT NULL,
  "completed_at"     timestamp with time zone DEFAULT now(),
  CONSTRAINT "workout_logs_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."workout_logs"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."workout_logs" FROM "anon";

CREATE TABLE "public"."workouts" (
  "id"          uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "user_id"     uuid                     NOT NULL,
  "title"       text                     NOT NULL,
  "description" text,
  "share_code"  text,
  "created_at"  timestamp with time zone DEFAULT now(),
  CONSTRAINT "workouts_pkey" PRIMARY KEY (id),
  CONSTRAINT "workouts_share_code_key" UNIQUE (share_code)
);

ALTER TABLE "public"."workouts"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."workouts" FROM "anon";

CREATE OR REPLACE FUNCTION public.delete_my_account()
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public', 'auth'
  AS $function$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Não autenticado';
  end if;
  delete from auth.users where id = uid;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."delete_my_account"() FROM PUBLIC, "anon";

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

  insert into public.set_logs (workout_log_id, exercise_id, set_number, weight_kg, reps)
  select
    log_id,
    (s->>'exercise_id')::uuid,
    (s->>'set_number')::int,
    (s->>'weight_kg')::numeric,
    (s->>'reps')::int
  from jsonb_array_elements(coalesce(p_sets, '[]'::jsonb)) s;

  return log_id;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."finish_workout"(uuid, text, integer, jsonb) FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.gen_share_code()
  RETURNS text
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
declare
  chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code  text;
  i     int;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(chars, 1 + floor(random() * length(chars))::int, 1);
    end loop;
    exit when not exists (select 1 from public.workouts where share_code = code);
  end loop;
  return code;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."gen_share_code"() FROM PUBLIC, "anon", "authenticated";

CREATE OR REPLACE FUNCTION public.handle_new_user()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
declare
  base text;
begin
  base := coalesce(
    nullif(new.raw_user_meta_data->>'username', ''),
    nullif(new.raw_user_meta_data->>'full_name', ''),
    split_part(new.email, '@', 1)
  );
  base := lower(regexp_replace(base, '[^a-zA-Z0-9_]+', '_', 'g'));

  insert into public.profiles (id, username, full_name)
  values (
    new.id,
    base || '_' || substr(replace(new.id::text, '-', ''), 1, 4),
    nullif(new.raw_user_meta_data->>'full_name', '')
  );
  return new;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."handle_new_user"() FROM PUBLIC, "anon", "authenticated";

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
      (workout_id, exercise_id, order_index, target_sets, target_reps, rest_seconds)
    values (new_id, new_ex, r.order_index, r.target_sets, r.target_reps, r.rest_seconds);
  end loop;

  return new_id;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."import_workout"(text) FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.rls_auto_enable()
  RETURNS event_trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog'
  AS $function$
DECLARE
  cmd record;
  tbl name;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        SELECT c.relname INTO tbl FROM pg_catalog.pg_class c WHERE c.oid = cmd.objid;
        EXECUTE format('alter table if exists %I.%I enable row level security', cmd.schema_name, tbl);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$;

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
    (workout_id, exercise_id, order_index, target_sets, target_reps, rest_seconds)
  select
    wid,
    (t.i->>'exercise_id')::uuid,
    (t.ord - 1)::int,
    coalesce((t.i->>'target_sets')::int, 3),
    coalesce(t.i->>'target_reps', '8-12'),
    coalesce((t.i->>'rest_seconds')::int, 90)
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as t(i, ord);

  return wid;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."save_workout"(uuid, text, text, jsonb) FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.set_share_code()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
begin
  if new.share_code is null then
    new.share_code := public.gen_share_code();
  end if;
  return new;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."set_share_code"() FROM PUBLIC, "anon", "authenticated";

ALTER TABLE "public"."profiles"
  ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."body_metrics"
  ADD CONSTRAINT "body_metrics_user_id_fkey" FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE "public"."set_logs"
  ADD CONSTRAINT "set_logs_exercise_id_fkey" FOREIGN KEY (exercise_id) REFERENCES public.exercises(id) ON DELETE SET NULL;

ALTER TABLE "public"."workout_exercises"
  ADD CONSTRAINT "workout_exercises_exercise_id_fkey" FOREIGN KEY (exercise_id) REFERENCES public.exercises(id) ON DELETE CASCADE;

ALTER TABLE "public"."set_logs"
  ADD CONSTRAINT "set_logs_workout_log_id_fkey" FOREIGN KEY (workout_log_id) REFERENCES public.workout_logs(id) ON DELETE CASCADE;

ALTER TABLE "public"."workout_logs"
  ADD CONSTRAINT "workout_logs_user_id_fkey" FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE "public"."workout_exercises"
  ADD CONSTRAINT "workout_exercises_workout_id_fkey" FOREIGN KEY (workout_id) REFERENCES public.workouts(id) ON DELETE CASCADE;

ALTER TABLE "public"."workout_logs"
  ADD CONSTRAINT "workout_logs_workout_id_fkey" FOREIGN KEY (workout_id) REFERENCES public.workouts(id) ON DELETE SET NULL;

ALTER TABLE "public"."workouts"
  ADD CONSTRAINT "workouts_user_id_fkey" FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

CREATE INDEX idx_metrics_user_date ON public.body_metrics USING btree (user_id, recorded_at);

CREATE INDEX idx_slogs_exercise ON public.set_logs USING btree (exercise_id);

CREATE INDEX idx_slogs_log ON public.set_logs USING btree (workout_log_id);

CREATE INDEX idx_wex_exercise ON public.workout_exercises USING btree (exercise_id);

CREATE INDEX idx_wex_workout ON public.workout_exercises USING btree (workout_id, order_index);

CREATE INDEX idx_wlogs_user_date ON public.workout_logs USING btree (user_id, completed_at DESC);

CREATE INDEX idx_workouts_user ON public.workouts USING btree (user_id, created_at DESC);

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

CREATE TRIGGER trg_workouts_share_code
  BEFORE INSERT ON public.workouts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_share_code();

CREATE POLICY "body_metrics_own" ON "public"."body_metrics"
  FOR ALL
  TO "authenticated"
  USING ((user_id = ( SELECT auth.uid() AS uid)))
  WITH CHECK ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "profiles_select_own" ON "public"."profiles"
  FOR SELECT
  TO "authenticated"
  USING ((id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "profiles_update_own" ON "public"."profiles"
  FOR UPDATE
  TO "authenticated"
  USING ((id = ( SELECT auth.uid() AS uid)))
  WITH CHECK ((id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "set_logs_own" ON "public"."set_logs"
  FOR ALL
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.workout_logs l
  WHERE ((l.id = set_logs.workout_log_id) AND (l.user_id = ( SELECT auth.uid() AS uid))))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.workout_logs l
  WHERE ((l.id = set_logs.workout_log_id) AND (l.user_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY "workout_logs_own" ON "public"."workout_logs"
  FOR ALL
  TO "authenticated"
  USING ((user_id = ( SELECT auth.uid() AS uid)))
  WITH CHECK ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "workouts_own" ON "public"."workouts"
  FOR ALL
  TO "authenticated"
  USING ((user_id = ( SELECT auth.uid() AS uid)))
  WITH CHECK ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "Avatares são públicos para leitura" ON "storage"."objects"
  FOR SELECT
  TO PUBLIC
  USING ((bucket_id = 'avatars'::text));

CREATE POLICY "Usuário atualiza próprio avatar" ON "storage"."objects"
  FOR UPDATE
  TO "authenticated"
  USING (((bucket_id = 'avatars'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)))
  WITH CHECK (((bucket_id = 'avatars'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

CREATE POLICY "Usuário envia próprio avatar" ON "storage"."objects"
  FOR INSERT
  TO "authenticated"
  WITH CHECK (((bucket_id = 'avatars'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

CREATE POLICY "Usuário remove próprio avatar" ON "storage"."objects"
  FOR DELETE
  TO "authenticated"
  USING (((bucket_id = 'avatars'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

CREATE POLICY "exercise_media_delete" ON "storage"."objects"
  FOR DELETE
  TO "authenticated"
  USING (((bucket_id = 'exercise-media'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));

CREATE POLICY "exercise_media_insert" ON "storage"."objects"
  FOR INSERT
  TO "authenticated"
  WITH CHECK (((bucket_id = 'exercise-media'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));

CREATE POLICY "exercise_media_select" ON "storage"."objects"
  FOR SELECT
  TO "authenticated"
  USING (((bucket_id = 'exercise-media'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));

CREATE POLICY "exercise_media_update" ON "storage"."objects"
  FOR UPDATE
  TO "authenticated"
  USING (((bucket_id = 'exercise-media'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));

CREATE POLICY "progress_photos_delete" ON "storage"."objects"
  FOR DELETE
  TO "authenticated"
  USING (((bucket_id = 'progress-photos'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));

CREATE POLICY "progress_photos_insert" ON "storage"."objects"
  FOR INSERT
  TO "authenticated"
  WITH CHECK (((bucket_id = 'progress-photos'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));

CREATE POLICY "progress_photos_select" ON "storage"."objects"
  FOR SELECT
  TO "authenticated"
  USING (((bucket_id = 'progress-photos'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));

CREATE POLICY "progress_photos_update" ON "storage"."objects"
  FOR UPDATE
  TO "authenticated"
  USING (((bucket_id = 'progress-photos'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));

CREATE EVENT TRIGGER "ensure_rls"
  ON ddl_command_end
  WHEN TAG IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
  EXECUTE FUNCTION "public"."rls_auto_enable"();

GRANT EXECUTE ON FUNCTION "public"."delete_my_account"() TO "authenticated";

REVOKE ALL ON FUNCTION "public"."delete_my_account"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."delete_my_account"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."delete_my_account"() TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."finish_workout"(uuid, text, integer, jsonb) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."finish_workout"(uuid, text, integer, jsonb) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."finish_workout"(uuid, text, integer, jsonb) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."finish_workout"(uuid, text, integer, jsonb) TO "service_role";

REVOKE ALL ON FUNCTION "public"."gen_share_code"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."gen_share_code"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."gen_share_code"() TO "service_role";

REVOKE ALL ON FUNCTION "public"."handle_new_user"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."handle_new_user"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."handle_new_user"() TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."import_workout"(text) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."import_workout"(text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."import_workout"(text) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."import_workout"(text) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."rls_auto_enable"() TO PUBLIC, "anon", "authenticated";

REVOKE ALL ON FUNCTION "public"."rls_auto_enable"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."rls_auto_enable"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."rls_auto_enable"() TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."save_workout"(uuid, text, text, jsonb) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."save_workout"(uuid, text, text, jsonb) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."save_workout"(uuid, text, text, jsonb) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."save_workout"(uuid, text, text, jsonb) TO "service_role";

REVOKE ALL ON FUNCTION "public"."set_share_code"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."set_share_code"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."set_share_code"() TO "service_role";

REVOKE ALL ON TABLE "public"."body_metrics" FROM "authenticated";

GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE "public"."body_metrics" TO "authenticated";

REVOKE ALL ON TABLE "public"."body_metrics" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."body_metrics" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."body_metrics" TO "service_role";

REVOKE ALL ON TABLE "public"."exercises" FROM "authenticated";

GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE "public"."exercises" TO "authenticated";

REVOKE ALL ON TABLE "public"."exercises" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."exercises" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."exercises" TO "service_role";

REVOKE ALL ON TABLE "public"."profiles" FROM "authenticated";

GRANT SELECT, UPDATE ON TABLE "public"."profiles" TO "authenticated";

REVOKE ALL ON TABLE "public"."profiles" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."profiles" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."profiles" TO "service_role";

REVOKE ALL ON TABLE "public"."set_logs" FROM "authenticated";

GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE "public"."set_logs" TO "authenticated";

REVOKE ALL ON TABLE "public"."set_logs" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."set_logs" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."set_logs" TO "service_role";

REVOKE ALL ON TABLE "public"."workout_exercises" FROM "authenticated";

GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE "public"."workout_exercises" TO "authenticated";

REVOKE ALL ON TABLE "public"."workout_exercises" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."workout_exercises" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."workout_exercises" TO "service_role";

REVOKE ALL ON TABLE "public"."workout_logs" FROM "authenticated";

GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE "public"."workout_logs" TO "authenticated";

REVOKE ALL ON TABLE "public"."workout_logs" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."workout_logs" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."workout_logs" TO "service_role";

REVOKE ALL ON TABLE "public"."workouts" FROM "authenticated";

GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE "public"."workouts" TO "authenticated";

REVOKE ALL ON TABLE "public"."workouts" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."workouts" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."workouts" TO "service_role";

ALTER TABLE "public"."exercises"
  ADD CONSTRAINT "exercises_user_id_fkey" FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

CREATE INDEX idx_exercises_user ON public.exercises USING btree (user_id);

CREATE POLICY "exercises_own" ON "public"."exercises"
  FOR ALL
  TO "authenticated"
  USING ((user_id = ( SELECT auth.uid() AS uid)))
  WITH CHECK ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "wex_own" ON "public"."workout_exercises"
  FOR ALL
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.workouts w
  WHERE ((w.id = workout_exercises.workout_id) AND (w.user_id = ( SELECT auth.uid() AS uid))))))
  WITH CHECK (((EXISTS ( SELECT 1
   FROM public.workouts w
  WHERE ((w.id = workout_exercises.workout_id) AND (w.user_id = ( SELECT auth.uid() AS uid))))) AND (EXISTS ( SELECT 1
   FROM public.exercises e
  WHERE ((e.id = workout_exercises.exercise_id) AND (e.user_id = ( SELECT auth.uid() AS uid)))))));

