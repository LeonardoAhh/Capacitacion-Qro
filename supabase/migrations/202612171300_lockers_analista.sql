-- Analista (Reclutamiento) asigna el locker al dar de alta e imprime la entrega (RG-REC-039):
-- puede ver y asignar lockers, sin entrar a tallas, stock ni entregas de uniformes.

CREATE OR REPLACE FUNCTION public.puede_asignar_lockers()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.puede_gestionar_lockers() OR public.get_my_role() = 'analista';
$$;

REVOKE ALL ON FUNCTION public.puede_asignar_lockers() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.puede_asignar_lockers() TO authenticated;

DROP POLICY IF EXISTS lockers_select ON public.lockers;
CREATE POLICY lockers_select ON public.lockers
  FOR SELECT TO authenticated USING (public.puede_asignar_lockers());
DROP POLICY IF EXISTS lockers_insert ON public.lockers;
CREATE POLICY lockers_insert ON public.lockers
  FOR INSERT TO authenticated WITH CHECK (public.puede_asignar_lockers());
DROP POLICY IF EXISTS lockers_update ON public.lockers;
CREATE POLICY lockers_update ON public.lockers
  FOR UPDATE TO authenticated
  USING (public.puede_asignar_lockers())
  WITH CHECK (public.puede_asignar_lockers());
-- Borrar lockers del inventario sigue siendo solo de Lockers y Uniformes (lockers_delete sin cambios).
