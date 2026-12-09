-- Reporte diario de asistencia (workspace Reclutamiento), traído de rys.
-- Un renglón por mes: filas crudas del reporte en `data` y los totales ya calculados.

CREATE TABLE IF NOT EXISTS public.reportes_diarios (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mes               text NOT NULL UNIQUE CHECK (mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  data              jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_empleados   integer NOT NULL DEFAULT 0,
  total_incidencias integer NOT NULL DEFAULT 0,
  tasa_asistencia   numeric(6,2) NOT NULL DEFAULT 0,
  dias_disponibles  integer NOT NULL DEFAULT 0,
  total_ausentismo  integer NOT NULL DEFAULT 0,
  pct_ausentismo    numeric(6,2) NOT NULL DEFAULT 0,
  uploaded_by       uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.puede_usar_reclutamiento()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.get_my_role() IN ('dev', 'admin', 'analista');
$$;

REVOKE ALL ON FUNCTION public.puede_usar_reclutamiento() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.puede_usar_reclutamiento() TO authenticated;

ALTER TABLE public.reportes_diarios ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reportes_diarios FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reportes_diarios TO authenticated;

DROP POLICY IF EXISTS reportes_diarios_select ON public.reportes_diarios;
CREATE POLICY reportes_diarios_select ON public.reportes_diarios
  FOR SELECT TO authenticated USING (public.puede_usar_reclutamiento());
DROP POLICY IF EXISTS reportes_diarios_insert ON public.reportes_diarios;
CREATE POLICY reportes_diarios_insert ON public.reportes_diarios
  FOR INSERT TO authenticated WITH CHECK (public.puede_usar_reclutamiento());
DROP POLICY IF EXISTS reportes_diarios_update ON public.reportes_diarios;
CREATE POLICY reportes_diarios_update ON public.reportes_diarios
  FOR UPDATE TO authenticated
  USING (public.puede_usar_reclutamiento())
  WITH CHECK (public.puede_usar_reclutamiento());
DROP POLICY IF EXISTS reportes_diarios_delete ON public.reportes_diarios;
CREATE POLICY reportes_diarios_delete ON public.reportes_diarios
  FOR DELETE TO authenticated USING (public.puede_usar_reclutamiento());
