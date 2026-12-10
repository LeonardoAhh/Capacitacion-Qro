-- ============================================================
-- Alerta de cumplimiento de Capacitación: debajo de la meta pero desde este % sale en ámbar; abajo,
-- en rojo. Antes estaba fija en 50 en el código. Se edita en Catálogos › Parámetros y, como las
-- demás metas de tablero, la puede leer cualquier cuenta.
-- Se puede volver a correr: no pisa un valor ya cambiado.
-- ============================================================
BEGIN;

INSERT INTO public.parametros_reclutamiento (clave, valor) VALUES ('alerta_capacitacion', '50')
ON CONFLICT (clave) DO NOTHING;

DROP POLICY IF EXISTS parametros_metas_select ON public.parametros_reclutamiento;
CREATE POLICY parametros_metas_select ON public.parametros_reclutamiento
  FOR SELECT TO authenticated
  USING (clave IN ('meta_capacitacion', 'alerta_capacitacion', 'meta_rg', 'meta_incidentes_mes', 'limite_en_progreso'));

COMMIT;
