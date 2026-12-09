-- ============================================================
-- Corrige "solo dev" en Plantilla autorizada: get_my_role() devuelve 'dev' también para admin y
-- analista, así que sus permisos de escritura usan ahora el rol real (mi_rol()).
-- Solo hace falta si ya se corrió 202612091400_plantilla_autorizada.sql antes de este cambio.
-- Rutas (202612091600) y Ausencias (202612091700) ya traen la corrección: si se corrieron antes,
-- vuelve a correrlas completas (se pueden repetir sin perder datos).
-- ============================================================
BEGIN;

-- Rol real de la cuenta. get_my_role() devuelve 'dev' también para admin y analista
-- (202611251000_admin_igual_que_dev.sql); lo que es solo de dev usa esta.
CREATE OR REPLACE FUNCTION public.mi_rol()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE user_id = auth.uid();
$$;
REVOKE ALL ON FUNCTION public.mi_rol() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mi_rol() TO authenticated;

DROP POLICY IF EXISTS plantilla_autorizada_insert ON public.plantilla_autorizada;
CREATE POLICY plantilla_autorizada_insert ON public.plantilla_autorizada
  FOR INSERT TO authenticated WITH CHECK (public.mi_rol() = 'dev');
DROP POLICY IF EXISTS plantilla_autorizada_update ON public.plantilla_autorizada;
CREATE POLICY plantilla_autorizada_update ON public.plantilla_autorizada
  FOR UPDATE TO authenticated USING (public.mi_rol() = 'dev') WITH CHECK (public.mi_rol() = 'dev');
DROP POLICY IF EXISTS plantilla_autorizada_delete ON public.plantilla_autorizada;
CREATE POLICY plantilla_autorizada_delete ON public.plantilla_autorizada
  FOR DELETE TO authenticated USING (public.mi_rol() = 'dev');

COMMIT;
