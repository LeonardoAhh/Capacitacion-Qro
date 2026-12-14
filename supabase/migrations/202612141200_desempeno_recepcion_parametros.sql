-- ============================================================
-- Recepción de físicos de las semestrales en Catálogos › Parámetros (antes fija en el código y en
-- esta función). Es la única ventana en que se captura la semestral; al cerrar pasa a Regularización.
-- Inicio y fin son día y mes sin año: el inicio cae en el año del periodo (JUN-NOV 2026 → dic 2026)
-- y si el fin es antes que el inicio, cae en el año siguiente. Igual en lib/desempeno/ventana-entrega.ts.
-- Cualquier cuenta con sesión las lee (Desempeño y el asistente); edita solo dev.
-- Se puede volver a correr: no pisa valores ya cambiados.
-- ============================================================
BEGIN;

INSERT INTO public.parametros_reclutamiento (clave, valor) VALUES
  ('recepcion_dic_may_inicio', '{"mes": 6, "dia": 1}'),
  ('recepcion_dic_may_fin', '{"mes": 6, "dia": 15}'),
  ('recepcion_jun_nov_inicio', '{"mes": 12, "dia": 1}'),
  ('recepcion_jun_nov_fin', '{"mes": 12, "dia": 15}')
ON CONFLICT (clave) DO NOTHING;

DROP POLICY IF EXISTS parametros_recepcion_select ON public.parametros_reclutamiento;
CREATE POLICY parametros_recepcion_select ON public.parametros_reclutamiento
  FOR SELECT TO authenticated
  USING (clave IN ('recepcion_dic_may_inicio', 'recepcion_dic_may_fin', 'recepcion_jun_nov_inicio', 'recepcion_jun_nov_fin'));

-- Último día de la recepción de un semestre ('DIC-MAY' o 'JUN-NOV') del año dado.
CREATE OR REPLACE FUNCTION public.desempeno_fin_recepcion(p_etiqueta text, p_anio integer)
RETURNS date
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_prefijo text := 'recepcion_' || lower(replace(p_etiqueta, '-', '_'));
  v_inicio jsonb;
  v_fin jsonb;
BEGIN
  SELECT valor INTO v_inicio FROM public.parametros_reclutamiento WHERE clave = v_prefijo || '_inicio';
  SELECT valor INTO v_fin FROM public.parametros_reclutamiento WHERE clave = v_prefijo || '_fin';
  IF v_inicio IS NULL OR v_fin IS NULL THEN
    RAISE EXCEPTION 'Faltan las fechas de recepción de % en parámetros', p_etiqueta;
  END IF;
  RETURN make_date(
    p_anio + CASE WHEN (v_fin->>'mes')::int * 100 + (v_fin->>'dia')::int < (v_inicio->>'mes')::int * 100 + (v_inicio->>'dia')::int THEN 1 ELSE 0 END,
    (v_fin->>'mes')::int,
    (v_fin->>'dia')::int
  );
END;
$$;

REVOKE ALL ON FUNCTION public.desempeno_fin_recepcion(text, integer) FROM PUBLIC, anon;

CREATE OR REPLACE FUNCTION public.desempeno_regularizacion_pendientes()
RETURNS TABLE (
  numero text,
  nombre text,
  puesto text,
  periodo text,
  fecha_limite date,
  origen text,
  hito_nuevo_ingreso smallint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_hoy date := (now() AT TIME ZONE 'America/Mexico_City')::date;
BEGIN
  IF auth.uid() IS NULL OR coalesce(public.get_my_role(), '') NOT IN ('admin', 'dev') THEN
    RAISE EXCEPTION 'Acceso no autorizado a regularización'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  WITH meses AS (
    SELECT ARRAY['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC']::text[] AS nombres
  ),
  primer_semestre AS (
    SELECT min(
      CASE WHEN p.periodo_normalizado LIKE 'DIC-MAY %'
        THEN make_date(right(p.periodo_normalizado, 4)::integer, 5, 31)
        ELSE make_date(right(p.periodo_normalizado, 4)::integer, 11, 30)
      END
    ) AS fecha_cierre
    FROM (
      SELECT upper(regexp_replace(regexp_replace(btrim(e.periodo), '[[:space:]]*-[[:space:]]*', '-', 'g'), '[[:space:]]+', ' ', 'g')) AS periodo_normalizado
      FROM public.evaluaciones_desempeno e
      WHERE e.periodo IS NOT NULL
    ) p
    WHERE p.periodo_normalizado ~ '^(DIC-MAY|JUN-NOV) [0-9]{4}$'
  ),
  mensuales AS (
    SELECT n.numero, n.nombre, coalesce(n.puesto, '') AS puesto,
      m.nombres[CASE WHEN extract(month FROM plazo.fecha)::integer = 1 THEN 12 ELSE extract(month FROM plazo.fecha)::integer - 1 END]
        || '-' || m.nombres[extract(month FROM plazo.fecha)::integer]
        || ' ' || extract(year FROM plazo.fecha)::integer AS periodo,
      plazo.fecha AS fecha_limite,
      'nuevo_ingreso'::text AS origen,
      plazo.hito AS hito_nuevo_ingreso
    FROM public.nuevo_ingreso n
    CROSS JOIN meses m
    CROSS JOIN LATERAL (VALUES
      (n.eval_1_fecha, n.eval_1_calificacion, 1::smallint),
      (n.eval_2_fecha, n.eval_2_calificacion, 2::smallint),
      (n.eval_3_fecha, n.eval_3_calificacion, 3::smallint)
    ) AS plazo(fecha, calificacion, hito)
    WHERE n.numero IS NOT NULL
      AND n.tipo_contrato IS DISTINCT FROM 'Indeterminado'
      AND plazo.calificacion IS NULL
      AND plazo.fecha < v_hoy - CASE WHEN plazo.hito IN (1, 2) THEN 1 ELSE 0 END
  ),
  semestrales AS (
    SELECT e.numero, e.nombre, coalesce(e.puesto, '') AS puesto,
      tramo.etiqueta || ' ' || anos.anio AS periodo,
      tramo.fecha_limite,
      'planta'::text AS origen,
      NULL::smallint AS hito_nuevo_ingreso
    FROM public.employees e
    CROSS JOIN primer_semestre inicio
    CROSS JOIN LATERAL generate_series(
      extract(year FROM inicio.fecha_cierre)::integer,
      extract(year FROM v_hoy)::integer
    ) AS anos(anio)
    CROSS JOIN LATERAL (VALUES
      ('DIC-MAY'::text, make_date(anos.anio, 5, 31), public.desempeno_fin_recepcion('DIC-MAY', anos.anio)),
      ('JUN-NOV'::text, make_date(anos.anio, 11, 30), public.desempeno_fin_recepcion('JUN-NOV', anos.anio))
    ) AS tramo(etiqueta, fecha_cierre, fecha_limite)
    WHERE e.numero IS NOT NULL
      AND tramo.fecha_cierre >= inicio.fecha_cierre
      AND tramo.fecha_limite < v_hoy
      AND public.desempeno_es_elegible_periodo(tramo.etiqueta || ' ' || anos.anio, e.numero)
      AND NOT EXISTS (
        SELECT 1 FROM public.nuevo_ingreso n
        WHERE n.numero = e.numero AND n.tipo_contrato IS DISTINCT FROM 'Indeterminado'
      )
  ),
  candidatas AS (
    SELECT * FROM mensuales
    UNION ALL
    SELECT * FROM semestrales
  ),
  unicas AS (
    SELECT DISTINCT ON (c.numero, c.periodo, c.hito_nuevo_ingreso)
      c.numero, c.nombre, c.puesto, c.periodo, c.fecha_limite, c.origen, c.hito_nuevo_ingreso
    FROM candidatas c
    ORDER BY c.numero, c.periodo, c.hito_nuevo_ingreso, c.fecha_limite
  )
  SELECT c.numero, c.nombre, c.puesto, c.periodo, c.fecha_limite, c.origen, c.hito_nuevo_ingreso
  FROM unicas c
  WHERE c.hito_nuevo_ingreso IS NOT NULL OR NOT EXISTS (
    SELECT 1 FROM public.evaluaciones_desempeno guardada
    WHERE guardada.numero_empleado = c.numero
      AND upper(regexp_replace(regexp_replace(btrim(guardada.periodo), '[[:space:]]*-[[:space:]]*', '-', 'g'), '[[:space:]]+', ' ', 'g')) = c.periodo
  )
  ORDER BY c.fecha_limite, c.nombre, c.periodo, c.hito_nuevo_ingreso;
END;
$$;

COMMIT;
