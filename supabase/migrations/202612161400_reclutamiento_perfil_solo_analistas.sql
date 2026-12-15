-- Filtra Perfil automáticamente para que solo incluya cuentas con puesto real de Analista de Reclutamiento en Plantilla.
BEGIN;

CREATE OR REPLACE FUNCTION public.es_puesto_analista_reclutamiento(p_puesto text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT
    translate(upper(coalesce(p_puesto, '')), 'ÁÉÍÓÚÜ', 'AEIOUU') LIKE '%ANALISTA%'
    AND translate(upper(coalesce(p_puesto, '')), 'ÁÉÍÓÚÜ', 'AEIOUU') LIKE '%RECLUTAMIENTO%'
    AND translate(upper(coalesce(p_puesto, '')), 'ÁÉÍÓÚÜ', 'AEIOUU') NOT LIKE '%COORDINADOR%';
$$;

-- True solo para el Coordinador (dev) o cuentas cuyo puesto en Plantilla/Nuevo ingreso es Analista de Reclutamiento.
CREATE OR REPLACE FUNCTION public.tiene_perfil_reclutamiento()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_numero text;
  v_puesto text;
BEGIN
  IF v_actor IS NULL OR NOT public.puede_usar_reclutamiento() THEN
    RETURN false;
  END IF;
  IF public.mi_rol() = 'dev' THEN
    RETURN true;
  END IF;

  SELECT nullif(btrim(p.numero_empleado), '') INTO v_numero
  FROM public.profiles p
  WHERE p.user_id = v_actor;

  IF v_numero IS NULL THEN
    RETURN false;
  END IF;

  SELECT coalesce(
    (SELECT e.puesto FROM public.employees e WHERE e.numero = v_numero LIMIT 1),
    (SELECT ni.puesto FROM public.nuevo_ingreso ni WHERE ni.numero = v_numero LIMIT 1)
  ) INTO v_puesto;

  RETURN public.es_puesto_analista_reclutamiento(v_puesto);
END;
$$;

REVOKE ALL ON FUNCTION public.tiene_perfil_reclutamiento() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tiene_perfil_reclutamiento() TO authenticated;

CREATE OR REPLACE FUNCTION public.listar_perfiles_reclutamiento()
RETURNS TABLE (
  user_id          uuid,
  role             text,
  display_name     text,
  email            text,
  numero_empleado  text,
  nombre_empleado  text,
  puesto           text,
  fecha_ingreso    date,
  departamento     text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_es_dev boolean := public.mi_rol() = 'dev';
BEGIN
  IF v_actor IS NULL OR NOT public.puede_usar_reclutamiento() THEN
    RAISE EXCEPTION 'Tu cuenta no tiene acceso al perfil de reclutamiento' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    p.user_id,
    p.role,
    p.display_name,
    p.email,
    nullif(btrim(p.numero_empleado), '') AS numero_empleado,
    coalesce(e.nombre, ni.nombre) AS nombre_empleado,
    coalesce(e.puesto, ni.puesto) AS puesto,
    coalesce(e.fecha_ingreso, ni.fecha_ingreso) AS fecha_ingreso,
    coalesce(e.departamento, ni.departamento) AS departamento
  FROM public.profiles p
  LEFT JOIN LATERAL (
    SELECT emp.nombre, emp.puesto, emp.fecha_ingreso, emp.departamento
    FROM public.employees emp
    WHERE emp.numero = nullif(btrim(p.numero_empleado), '')
    LIMIT 1
  ) e ON true
  LEFT JOIN LATERAL (
    SELECT nh.nombre, nh.puesto, nh.fecha_ingreso, nh.departamento
    FROM public.nuevo_ingreso nh
    WHERE nh.numero = nullif(btrim(p.numero_empleado), '')
    LIMIT 1
  ) ni ON true
  WHERE p.role IN ('analista', 'dev', 'admin')
    AND (
      (public.es_puesto_analista_reclutamiento(coalesce(e.puesto, ni.puesto)) AND (v_es_dev OR p.user_id = v_actor))
      OR (v_es_dev AND p.user_id = v_actor)
    )
  ORDER BY
    CASE WHEN p.user_id = v_actor THEN 1 ELSE 0 END,
    coalesce(e.nombre, ni.nombre, nullif(btrim(p.display_name), ''), p.email);
END;
$$;

REVOKE ALL ON FUNCTION public.listar_perfiles_reclutamiento() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.listar_perfiles_reclutamiento() TO authenticated;

COMMIT;
