-- ============================================================
-- Carga masiva temporal de rutas desde Plantilla (solo dev), mientras RH termina de capturarlas
-- empleado por empleado.
--
--   asignar_rutas_empleados(p_filas)  [{ numero, ruta, colonia, parada }, ...]
--
-- Solo cambia ruta, colonia y parada de los números que vienen; los demás empleados y la clave de
-- horario se quedan como están. "N/A" = no usa transporte (sin colonia ni parada). Todo o nada:
-- si una fila no es válida, no se cambia ningún empleado. Devuelve cuántos se actualizaron y qué
-- números no están en Plantilla.
-- Corre después de 202612091600_rutas_transporte.sql. Se puede volver a correr.
-- ============================================================
BEGIN;

CREATE OR REPLACE FUNCTION public.asignar_rutas_empleados(p_filas jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actualizados integer;
  v_sin_empleado text[];
  v_problema text;
BEGIN
  IF public.mi_rol() IS DISTINCT FROM 'dev' THEN
    RAISE EXCEPTION 'Solo dev puede cargar rutas' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_filas) <> 'array' OR jsonb_array_length(p_filas) = 0 THEN
    RAISE EXCEPTION 'La carga no tiene renglones' USING ERRCODE = '22023';
  END IF;

  DROP TABLE IF EXISTS pg_temp.carga_rutas;
  CREATE TEMP TABLE carga_rutas ON COMMIT DROP AS
  SELECT
    ltrim(btrim(f->>'numero'), '0') AS numero,
    upper(regexp_replace(btrim(coalesce(f->>'ruta', '')), '\s+', ' ', 'g')) AS ruta,
    nullif(btrim(f->>'colonia'), '') AS colonia,
    nullif(btrim(f->>'parada'), '') AS parada
  FROM jsonb_array_elements(p_filas) f;

  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM carga_rutas WHERE coalesce(numero, '') = '') THEN 'Hay renglones sin número de empleado'
    WHEN EXISTS (SELECT 1 FROM carga_rutas GROUP BY numero HAVING count(*) > 1) THEN
      'Números repetidos: ' || (SELECT string_agg(numero, ', ') FROM (SELECT numero FROM carga_rutas GROUP BY numero HAVING count(*) > 1) d)
    WHEN EXISTS (SELECT 1 FROM carga_rutas WHERE ruta = '') THEN 'Hay renglones sin ruta (usa N/A si no usa transporte)'
    WHEN EXISTS (SELECT 1 FROM carga_rutas c WHERE c.ruta <> 'N/A'
      AND NOT EXISTS (SELECT 1 FROM rutas_transporte r WHERE upper(regexp_replace(r.nombre, '\s+', ' ', 'g')) = c.ruta)) THEN
      'Rutas que no existen en el catálogo: ' || (SELECT string_agg(DISTINCT c.ruta, ', ') FROM carga_rutas c WHERE c.ruta <> 'N/A'
        AND NOT EXISTS (SELECT 1 FROM rutas_transporte r WHERE upper(regexp_replace(r.nombre, '\s+', ' ', 'g')) = c.ruta))
    WHEN EXISTS (SELECT 1 FROM carga_rutas WHERE ruta <> 'N/A' AND (colonia IS NULL OR parada IS NULL OR upper(parada) = 'N/A')) THEN
      'Empleados con ruta pero sin colonia o parada: ' || (SELECT string_agg(numero, ', ') FROM carga_rutas
        WHERE ruta <> 'N/A' AND (colonia IS NULL OR parada IS NULL OR upper(parada) = 'N/A'))
  END INTO v_problema;
  IF v_problema IS NOT NULL THEN
    RAISE EXCEPTION '%', v_problema USING ERRCODE = '22023';
  END IF;

  UPDATE employees e SET
    ruta = CASE WHEN c.ruta = 'N/A' THEN 'N/A' ELSE r.nombre END,
    colonia = CASE WHEN c.ruta = 'N/A' THEN NULL ELSE c.colonia END,
    parada = CASE WHEN c.ruta = 'N/A' THEN NULL ELSE c.parada END
  FROM carga_rutas c
  LEFT JOIN rutas_transporte r ON upper(regexp_replace(r.nombre, '\s+', ' ', 'g')) = c.ruta
  WHERE ltrim(btrim(e.numero), '0') = c.numero;
  GET DIAGNOSTICS v_actualizados = ROW_COUNT;

  SELECT coalesce(array_agg(c.numero ORDER BY c.numero), '{}') INTO v_sin_empleado
  FROM carga_rutas c WHERE NOT EXISTS (SELECT 1 FROM employees e WHERE ltrim(btrim(e.numero), '0') = c.numero);

  RETURN jsonb_build_object('actualizados', v_actualizados, 'sin_empleado', to_jsonb(v_sin_empleado));
END;
$$;

REVOKE ALL ON FUNCTION public.asignar_rutas_empleados(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.asignar_rutas_empleados(jsonb) TO authenticated;

COMMIT;
