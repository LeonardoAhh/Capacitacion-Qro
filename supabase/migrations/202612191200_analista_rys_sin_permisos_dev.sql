-- ============================================================
-- analista_rys deja de valer como dev en la base: solo Reclutamiento y su Kanban.
-- 202612181800 lo hacía 'dev' en get_my_role(), y con eso podía escribir en todo lo que
-- se protege con get_my_role() = 'dev' (objetivos, catálogos, firmas de RH).
-- Debe coincidir con lib/constants/roles.ts. Se puede volver a correr.
-- ============================================================
BEGIN;

-- 1. get_my_role(): analista_rys conserva su rol real.
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE role
    WHEN 'analista' THEN 'dev'
    WHEN 'admin'    THEN 'dev'
    ELSE role
  END
  FROM public.profiles
  WHERE user_id = auth.uid();
$$;

-- 2. Reclutamiento (candidatos, rutas, ausencias, tabulador, ILUO...): se abre con su rol real.
CREATE OR REPLACE FUNCTION public.puede_usar_reclutamiento()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.get_my_role() IN ('dev', 'admin', 'analista') OR public.mi_rol() = 'analista_rys';
$$;

REVOKE ALL ON FUNCTION public.puede_usar_reclutamiento() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.puede_usar_reclutamiento() TO authenticated;

-- 3. Kanban (tablero de Reclutamiento): sus políticas y funciones piden get_my_role() IN ('dev', 'admin').
DO $$
DECLARE
  pol RECORD;
  patron CONSTANT TEXT := '((public\.)?get_my_role\(\) = ANY \(ARRAY\[''dev''::text, ''admin''::text)\]\)';
  reemplazo CONSTANT TEXT := '\1, ''analista_rys''::text])';
  sentencia TEXT;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname, qual, with_check
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename LIKE 'kanban\_%'
      AND (qual ~ patron OR with_check ~ patron)
  LOOP
    sentencia := format('ALTER POLICY %I ON %I.%I', pol.policyname, pol.schemaname, pol.tablename);
    IF pol.qual IS NOT NULL THEN
      sentencia := sentencia || format(' USING (%s)', regexp_replace(pol.qual, patron, reemplazo, 'g'));
    END IF;
    IF pol.with_check IS NOT NULL THEN
      sentencia := sentencia || format(' WITH CHECK (%s)', regexp_replace(pol.with_check, patron, reemplazo, 'g'));
    END IF;
    EXECUTE sentencia;
  END LOOP;
END;
$$;

DO $$
DECLARE
  fn RECORD;
  definicion TEXT;
  nueva TEXT;
BEGIN
  FOR fn IN
    SELECT p.oid
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prokind = 'f'
      AND p.proname LIKE 'kanban\_%'
      AND p.prosrc LIKE '%get_my_role() %IN (''dev'', ''admin'')%'
  LOOP
    definicion := pg_get_functiondef(fn.oid);
    nueva := regexp_replace(
      definicion,
      '(get_my_role\(\) (NOT )?IN \(''dev'', ''admin'')\)',
      '\1, ''analista_rys'')',
      'g'
    );
    IF nueva IS DISTINCT FROM definicion THEN
      EXECUTE nueva;
    END IF;
  END LOOP;
END;
$$;

COMMIT;
