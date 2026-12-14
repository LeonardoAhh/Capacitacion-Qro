-- Restringe escritura de reportes_diarios solo al rol real dev (public.mi_rol()).
-- admin y analista conservan lectura (reportes_diarios_select) para consultar y comparar meses.
BEGIN;

DROP POLICY IF EXISTS reportes_diarios_insert ON public.reportes_diarios;
CREATE POLICY reportes_diarios_insert ON public.reportes_diarios
  FOR INSERT TO authenticated WITH CHECK (public.mi_rol() = 'dev');

DROP POLICY IF EXISTS reportes_diarios_update ON public.reportes_diarios;
CREATE POLICY reportes_diarios_update ON public.reportes_diarios
  FOR UPDATE TO authenticated
  USING (public.mi_rol() = 'dev')
  WITH CHECK (public.mi_rol() = 'dev');

DROP POLICY IF EXISTS reportes_diarios_delete ON public.reportes_diarios;
CREATE POLICY reportes_diarios_delete ON public.reportes_diarios
  FOR DELETE TO authenticated USING (public.mi_rol() = 'dev');

COMMIT;
