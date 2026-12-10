-- ============================================================
-- Temporada navideña del login: del inicio al fin (día y mes, puede cruzar el año) la pantalla de
-- acceso se ve navideña para todos. Se edita en Catálogos › Parámetros. Como el login aún no tiene
-- sesión, estas dos claves (y solo estas) las puede leer también anon.
-- Se puede volver a correr: no pisa valores ya cambiados.
-- ============================================================
BEGIN;

INSERT INTO public.parametros_reclutamiento (clave, valor) VALUES
  ('navidad_inicio', '{"mes": 12, "dia": 1}'),
  ('navidad_fin', '{"mes": 1, "dia": 6}')
ON CONFLICT (clave) DO NOTHING;

GRANT SELECT ON public.parametros_reclutamiento TO anon;
DROP POLICY IF EXISTS parametros_temporada_select ON public.parametros_reclutamiento;
CREATE POLICY parametros_temporada_select ON public.parametros_reclutamiento
  FOR SELECT TO anon, authenticated
  USING (clave IN ('navidad_inicio', 'navidad_fin'));

COMMIT;
