-- Amigos: pedidos/aceite, busca por username e visão ESTATÍSTICA do progresso + fichas dos amigos.
-- Nada de cargas, fotos ou medidas corporais é exposto: só contagens, frequência e fichas.
-- Aplicar com: bun x supabase db push --remote

create table if not exists public.friendships (
  id            uuid primary key default gen_random_uuid(),
  requester_id  uuid not null references public.profiles(id) on delete cascade,
  addressee_id  uuid not null references public.profiles(id) on delete cascade,
  status        text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at    timestamptz not null default now(),
  responded_at  timestamptz,
  constraint friendships_not_self check (requester_id <> addressee_id)
);

-- Um único vínculo por par de pessoas, independente de quem pediu.
create unique index if not exists friendships_pair_key
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index if not exists friendships_addressee_idx on public.friendships (addressee_id, status);
create index if not exists friendships_requester_idx on public.friendships (requester_id, status);

alter table public.friendships enable row level security;

drop policy if exists friendships_select on public.friendships;
create policy friendships_select on public.friendships
  for select to authenticated
  using (requester_id = (select auth.uid()) or addressee_id = (select auth.uid()));

-- Só quem recebeu o pedido pode aceitá-lo (e apenas pending -> accepted).
drop policy if exists friendships_update on public.friendships;
create policy friendships_update on public.friendships
  for update to authenticated
  using (addressee_id = (select auth.uid()) and status = 'pending')
  with check (addressee_id = (select auth.uid()) and status = 'accepted');

-- Qualquer lado pode recusar, cancelar o pedido ou desfazer a amizade.
drop policy if exists friendships_delete on public.friendships;
create policy friendships_delete on public.friendships
  for delete to authenticated
  using (requester_id = (select auth.uid()) or addressee_id = (select auth.uid()));

revoke all on table public.friendships from anon, authenticated;
grant select, delete on table public.friendships to authenticated;
grant update (status, responded_at) on table public.friendships to authenticated;
-- INSERT só pela função request_friend (sem política de insert).

-- ---------------------------------------------------------------------------
-- Enviar pedido (ou aceitar automaticamente se a outra pessoa já tinha pedido).
-- Retorna: 'pending' | 'accepted'
-- ---------------------------------------------------------------------------
create or replace function public.request_friend(p_friend_id uuid)
  returns text
  language plpgsql
  security definer
  set search_path to 'public'
  as $function$
declare
  uid uuid := auth.uid();
  f   public.friendships;
begin
  if uid is null then raise exception 'Não autenticado'; end if;
  if p_friend_id = uid then raise exception 'Você não pode adicionar a si mesmo'; end if;
  if not exists (select 1 from public.profiles where id = p_friend_id) then
    raise exception 'Usuário não encontrado';
  end if;

  select * into f from public.friendships
   where least(requester_id, addressee_id) = least(uid, p_friend_id)
     and greatest(requester_id, addressee_id) = greatest(uid, p_friend_id);

  if found then
    if f.status = 'accepted' then return 'accepted'; end if;
    if f.addressee_id = uid then
      update public.friendships set status = 'accepted', responded_at = now() where id = f.id;
      return 'accepted';
    end if;
    return 'pending';
  end if;

  -- Limite simples contra spam de pedidos.
  if (select count(*) from public.friendships where requester_id = uid and status = 'pending') >= 50 then
    raise exception 'Muitos pedidos pendentes. Aguarde respostas antes de enviar mais.';
  end if;

  insert into public.friendships (requester_id, addressee_id) values (uid, p_friend_id);
  return 'pending';
end;
$function$;

-- ---------------------------------------------------------------------------
-- Busca por username (prefixo, mínimo 3 letras). Só expõe id, username e foto.
-- relation: none | outgoing | incoming | accepted
-- ---------------------------------------------------------------------------
create or replace function public.search_profiles(p_query text)
  returns table (id uuid, username text, avatar_url text, relation text)
  language sql
  stable
  security definer
  set search_path to 'public'
  as $function$
  select
    p.id,
    p.username,
    p.avatar_url,
    coalesce((
      select case
               when f.status = 'accepted' then 'accepted'
               when f.requester_id = auth.uid() then 'outgoing'
               else 'incoming'
             end
        from public.friendships f
       where (f.requester_id = auth.uid() and f.addressee_id = p.id)
          or (f.requester_id = p.id and f.addressee_id = auth.uid())
       limit 1
    ), 'none') as relation
  from public.profiles p
  where auth.uid() is not null
    and p.id <> auth.uid()
    and char_length(trim(p_query)) >= 3
    and starts_with(p.username, lower(trim(p_query)))
  order by p.username
  limit 20;
$function$;

-- ---------------------------------------------------------------------------
-- Lista amigos e pedidos (recebidos/enviados). Nome completo só para amigos aceitos.
-- ---------------------------------------------------------------------------
create or replace function public.list_friends()
  returns table (
    friendship_id uuid,
    friend_id     uuid,
    username      text,
    full_name     text,
    avatar_url    text,
    status        text,
    direction     text,
    created_at    timestamptz
  )
  language sql
  stable
  security definer
  set search_path to 'public'
  as $function$
  select
    f.id,
    p.id,
    p.username,
    case when f.status = 'accepted' then p.full_name else null end,
    p.avatar_url,
    f.status,
    case
      when f.status = 'accepted' then 'friend'
      when f.requester_id = auth.uid() then 'outgoing'
      else 'incoming'
    end,
    f.created_at
  from public.friendships f
  join public.profiles p
    on p.id = case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end
  where auth.uid() is not null
    and (f.requester_id = auth.uid() or f.addressee_id = auth.uid())
  order by f.status desc, p.username;
$function$;

create or replace function public.are_friends(p_a uuid, p_b uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path to 'public'
  as $function$
  select exists (
    select 1 from public.friendships
     where status = 'accepted'
       and least(requester_id, addressee_id) = least(p_a, p_b)
       and greatest(requester_id, addressee_id) = greatest(p_a, p_b)
  );
$function$;

-- ---------------------------------------------------------------------------
-- Progresso ESTATÍSTICO de um amigo (sem cargas, fotos ou medidas corporais).
-- ---------------------------------------------------------------------------
create or replace function public.friend_stats(p_friend_id uuid, p_tz text default 'UTC')
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path to 'public'
  as $function$
declare
  uid        uuid := auth.uid();
  tz         text := coalesce(nullif(p_tz, ''), 'UTC');
  today      date;
  week_start date;
  result     jsonb;
begin
  if uid is null then raise exception 'Não autenticado'; end if;
  if not public.are_friends(uid, p_friend_id) then raise exception 'Vocês ainda não são amigos'; end if;

  today := (now() at time zone tz)::date;
  week_start := date_trunc('week', today::timestamp)::date; -- segunda-feira

  select jsonb_build_object(
    'total_workouts', (select count(*) from public.workout_logs where user_id = p_friend_id),
    'workouts_7d', (
      select count(*) from public.workout_logs
       where user_id = p_friend_id and completed_at >= now() - interval '7 days'),
    'workouts_30d', (
      select count(*) from public.workout_logs
       where user_id = p_friend_id and completed_at >= now() - interval '30 days'),
    'minutes_30d', (
      select coalesce(round(sum(duration_seconds) / 60.0), 0)::int from public.workout_logs
       where user_id = p_friend_id and completed_at >= now() - interval '30 days'),
    'avg_minutes', (
      select coalesce(round(avg(duration_seconds) / 60.0), 0)::int from public.workout_logs
       where user_id = p_friend_id),
    'last_workout_at', (
      select max(completed_at) from public.workout_logs where user_id = p_friend_id),
    'member_since', (select created_at from public.profiles where id = p_friend_id),
    'weekly', (
      select coalesce(jsonb_agg(jsonb_build_object('week', w.d::date, 'count', coalesce(c.n, 0)) order by w.d), '[]'::jsonb)
        from generate_series((week_start - 49)::timestamp, week_start::timestamp, interval '7 days') as w(d)
        left join (
          select date_trunc('week', (completed_at at time zone tz))::date as wk, count(*) as n
            from public.workout_logs
           where user_id = p_friend_id and completed_at >= now() - interval '60 days'
           group by 1
        ) c on c.wk = w.d::date
    ),
    'top_groups', (
      select coalesce(jsonb_agg(jsonb_build_object('group', g.muscle_group, 'sets', g.n) order by g.n desc), '[]'::jsonb)
        from (
          select e.muscle_group, count(*) as n
            from public.set_logs s
            join public.workout_logs l on l.id = s.workout_log_id
            join public.exercises e on e.id = s.exercise_id
           where l.user_id = p_friend_id and l.completed_at >= now() - interval '30 days'
           group by e.muscle_group
           order by n desc
           limit 5
        ) g
    )
  ) into result;

  return result;
end;
$function$;

-- ---------------------------------------------------------------------------
-- Fichas de um amigo (com código de compartilhamento para importar).
-- ---------------------------------------------------------------------------
create or replace function public.friend_workouts(p_friend_id uuid)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path to 'public'
  as $function$
declare
  uid    uuid := auth.uid();
  result jsonb;
begin
  if uid is null then raise exception 'Não autenticado'; end if;
  if not public.are_friends(uid, p_friend_id) then raise exception 'Vocês ainda não são amigos'; end if;

  select coalesce(jsonb_agg(w order by w_created desc), '[]'::jsonb) into result
  from (
    select
      wk.created_at as w_created,
      jsonb_build_object(
        'id', wk.id,
        'title', wk.title,
        'description', wk.description,
        'share_code', wk.share_code,
        'exercises', coalesce((
          select jsonb_agg(jsonb_build_object(
                   'name', e.name,
                   'muscle_group', e.muscle_group,
                   'target_sets', we.target_sets,
                   'target_reps', we.target_reps,
                   'rest_seconds', we.rest_seconds,
                   'target_duration_seconds', we.target_duration_seconds
                 ) order by we.order_index)
            from public.workout_exercises we
            join public.exercises e on e.id = we.exercise_id
           where we.workout_id = wk.id
        ), '[]'::jsonb)
      ) as w
    from public.workouts wk
    where wk.user_id = p_friend_id
  ) t;

  return result;
end;
$function$;

-- Funções expostas só a usuários logados.
revoke all on function public.request_friend(uuid) from public, anon;
revoke all on function public.search_profiles(text) from public, anon;
revoke all on function public.list_friends() from public, anon;
revoke all on function public.are_friends(uuid, uuid) from public, anon, authenticated;
revoke all on function public.friend_stats(uuid, text) from public, anon;
revoke all on function public.friend_workouts(uuid) from public, anon;

grant execute on function public.request_friend(uuid) to authenticated;
grant execute on function public.search_profiles(text) to authenticated;
grant execute on function public.list_friends() to authenticated;
grant execute on function public.friend_stats(uuid, text) to authenticated;
grant execute on function public.friend_workouts(uuid) to authenticated;
