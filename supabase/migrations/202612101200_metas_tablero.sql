-- ============================================================
-- Metas de los tableros de Capacitación, Seguridad y Kanban, que antes estaban escritas en el
-- código. Viven en parametros_reclutamiento junto a las de Reclutamiento para editarse en la misma
-- pantalla (Catálogos › Parámetros, solo dev); estas cuatro las puede leer cualquier cuenta.
--
--   meta_capacitacion    % de cursos aprobados que se espera por departamento.
--   meta_rg              % de cumplimiento de RG por trimestre.
--   meta_incidentes_mes  Accidentes al mes como máximo.
--   limite_en_progreso   Tarjetas en progreso por persona antes de avisar en el Kanban.
-- Se puede volver a correr: no pisa valores ya cambiados.
-- ============================================================
BEGIN;

INSERT INTO public.parametros_reclutamiento (clave, valor) VALUES
  ('meta_capacitacion', '80'),
  ('meta_rg', '70'),
  ('meta_incidentes_mes', '1'),
  ('limite_en_progreso', '3')
ON CONFLICT (clave) DO NOTHING;

DROP POLICY IF EXISTS parametros_metas_select ON public.parametros_reclutamiento;
CREATE POLICY parametros_metas_select ON public.parametros_reclutamiento
  FOR SELECT TO authenticated
  USING (clave IN ('meta_capacitacion', 'meta_rg', 'meta_incidentes_mes', 'limite_en_progreso'));

COMMIT;
