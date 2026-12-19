-- ============================================================
-- Nuevo rol analista_rys (solo Reclutamiento) y ajuste de ehs (sin Lockers).
-- Debe coincidir con lib/constants/roles.ts. Se puede volver a correr.
-- ============================================================
BEGIN;

-- 1. Permitir analista_rys en profiles.role
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('dev', 'analista', 'analista_rys', 'admin', 'auxiliar', 'ehs', 'evaluador'));

-- 2. Rol efectivo: analista_rys hereda los permisos base de operación (como analista y admin),
--    mientras public.mi_rol() conserva el rol real para restricciones exclusivas de dev.
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE role
    WHEN 'analista'     THEN 'dev'
    WHEN 'analista_rys' THEN 'dev'
    WHEN 'admin'        THEN 'dev'
    ELSE role
  END
  FROM public.profiles
  WHERE user_id = auth.uid();
$$;

-- 3. Lockers y Uniformes: solo dev, admin y auxiliar (ehs ya no gestiona lockers).
CREATE OR REPLACE FUNCTION public.puede_gestionar_lockers()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.mi_rol() IN ('dev', 'admin', 'auxiliar');
$$;

REVOKE ALL ON FUNCTION public.puede_gestionar_lockers() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.puede_gestionar_lockers() TO authenticated;

CREATE OR REPLACE FUNCTION public.puede_asignar_lockers()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.puede_gestionar_lockers() OR public.mi_rol() IN ('analista', 'analista_rys');
$$;

REVOKE ALL ON FUNCTION public.puede_asignar_lockers() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.puede_asignar_lockers() TO authenticated;

-- 4. Perfil ILUO de Reclutamiento: incluir analista_rys en el listado de perfiles.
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
  WHERE p.role IN ('analista', 'analista_rys', 'dev', 'admin')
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

-- 5. Ausencias: analista_rys también bloquea traslape de fechas con otros analistas.
CREATE OR REPLACE FUNCTION public.solicitar_ausencia(p_id uuid, p_tipo text, p_inicio date, p_fin date)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_rol text := public.mi_rol();
  v_hoy date := (now() AT TIME ZONE 'America/Mexico_City')::date;
  v_nombre text;
  v_guardada ausencias;
  v_numero text;
  v_descontar int;
BEGIN
  IF v_actor IS NULL OR NOT public.puede_usar_reclutamiento() THEN
    RAISE EXCEPTION 'Tu cuenta no puede solicitar ausencias' USING ERRCODE = '42501';
  END IF;
  IF p_id IS NULL OR p_tipo IS NULL OR p_tipo NOT IN ('vacaciones', 'permiso') OR p_inicio IS NULL OR p_fin IS NULL THEN
    RAISE EXCEPTION 'Elige el tipo y las fechas de la solicitud' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_guardada FROM ausencias WHERE id = p_id;
  IF FOUND THEN
    IF v_guardada.solicitante_id <> v_actor OR v_guardada.tipo <> p_tipo OR v_guardada.inicio <> p_inicio OR v_guardada.fin <> p_fin THEN
      RAISE EXCEPTION 'La solicitud ya existe con otros datos' USING ERRCODE = '23505';
    END IF;
    RETURN p_id;
  END IF;

  IF p_inicio < v_hoy THEN
    RAISE EXCEPTION 'La fecha de inicio no puede ser anterior a hoy' USING ERRCODE = '22023';
  END IF;
  IF p_fin < p_inicio THEN
    RAISE EXCEPTION 'La fecha final debe ser igual o posterior a la inicial' USING ERRCODE = '22023';
  END IF;

  IF p_tipo = 'vacaciones' THEN
    v_numero := public.numero_empleado_de(v_actor);
    SELECT c.descontar INTO v_descontar FROM public.calcular_vacaciones(v_numero, p_inicio, p_fin) c;
  END IF;

  SELECT coalesce(nullif(btrim(p.display_name), ''), u.email) INTO v_nombre
  FROM auth.users u LEFT JOIN profiles p ON p.user_id = u.id
  WHERE u.id = v_actor;

  INSERT INTO ausencias (id, solicitante_id, solicitante_nombre, tipo, inicio, fin, requiere_excepcion, bloquea_fechas,
    numero_empleado, dias_descontados)
  VALUES (p_id, v_actor, coalesce(v_nombre, 'Sin nombre'), p_tipo, p_inicio, p_fin,
    p_tipo = 'vacaciones' AND p_inicio < v_hoy + (SELECT (valor #>> '{}')::int FROM parametros_reclutamiento WHERE clave = 'dias_anticipacion'),
    v_rol IN ('analista', 'analista_rys'), v_numero, v_descontar);
  RETURN p_id;
END;
$$;

-- 6. Lectura de empleados y nuevo_ingreso (Rutas, Vacantes, Candidatos): incluir analista_rys en can_evaluate_employee.
DO $$
DECLARE
  definicion TEXT;
  nueva TEXT;
BEGIN
  definicion := pg_get_functiondef('public.can_evaluate_employee(text)'::regprocedure);
  IF position('''analista_rys''' IN definicion) = 0 THEN
    nueva := replace(
      definicion,
      'v_role IN (''dev'', ''analista'', ''admin'', ''auxiliar'')',
      'v_role IN (''dev'', ''analista'', ''analista_rys'', ''admin'', ''auxiliar'')'
    );
    IF nueva IS DISTINCT FROM definicion THEN
      EXECUTE nueva;
    END IF;
  END IF;
END;
$$;

-- 7. Funciones y políticas que leen profiles.role directo (Kanban miembros/colaboradores, etc.): incluir analista_rys.
DO $$
DECLARE
  fn RECORD;
  definicion TEXT;
  nueva TEXT;
BEGIN
  FOR fn IN
    SELECT p.oid
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prokind = 'f'
      AND p.proname <> 'profiles_guard_role'
      AND p.prosrc LIKE '%role IN (''dev'', ''analista'', ''admin'')%'
  LOOP
    definicion := pg_get_functiondef(fn.oid);
    nueva := replace(
      definicion,
      'role IN (''dev'', ''analista'', ''admin'')',
      'role IN (''dev'', ''analista'', ''analista_rys'', ''admin'')'
    );
    IF nueva IS DISTINCT FROM definicion THEN
      EXECUTE nueva;
    END IF;
  END LOOP;
END;
$$;

DO $$
DECLARE
  pol RECORD;
  patron CONSTANT TEXT := 'ARRAY\[''dev''::text, ''analista''::text, ''admin''::text\]';
  reemplazo CONSTANT TEXT := 'ARRAY[''dev''::text, ''analista''::text, ''analista_rys''::text, ''admin''::text]';
  sentencia TEXT;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname, qual, with_check
    FROM pg_policies
    WHERE schemaname IN ('public', 'storage')
      AND (qual ~ patron OR with_check ~ patron)
  LOOP
    sentencia := format('ALTER POLICY %I ON %I.%I', pol.policyname, pol.schemaname, pol.tablename);
    IF pol.qual IS NOT NULL THEN
      sentencia := sentencia || format(' USING (%s)', regexp_replace(pol.qual, patron, reemplazo, 'g'));
    END IF;
    IF pol.with_check IS NOT NULL THEN
      sentencia := sentencia || format(' WITH CHECK (%s)', regexp_replace(pol.with_check, patron, reemplazo, 'g'));
    END IF;
    EXECUTE sentencia;
  END LOOP;
END;
$$;

COMMIT;
