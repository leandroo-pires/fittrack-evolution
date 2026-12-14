-- Adiciona papel de usuário (user | admin) com proteção contra auto-promoção
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'user';

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_role_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check CHECK (role IN ('user', 'admin'));

-- Garante que usuários autenticados só possam atualizar seus dados pessoais (nunca a coluna role)
REVOKE UPDATE ON TABLE public.profiles FROM authenticated;
GRANT UPDATE (username, full_name, avatar_url) ON TABLE public.profiles TO authenticated;

-- Função auxiliar segura para verificação de admin nas policies RLS
CREATE OR REPLACE FUNCTION public.is_admin()
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
  );
$function$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- Atualiza políticas de edição e exclusão de exercises para permitir dono OU admin
DROP POLICY IF EXISTS "exercises_update_own" ON public.exercises;
DROP POLICY IF EXISTS "exercises_update_own_or_admin" ON public.exercises;
CREATE POLICY "exercises_update_own_or_admin" ON public.exercises
  FOR UPDATE
  TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_admin())
  WITH CHECK (user_id = (SELECT auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS "exercises_delete_own" ON public.exercises;
DROP POLICY IF EXISTS "exercises_delete_own_or_admin" ON public.exercises;
CREATE POLICY "exercises_delete_own_or_admin" ON public.exercises
  FOR DELETE
  TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_admin());
