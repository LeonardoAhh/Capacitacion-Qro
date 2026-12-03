-- ============================================================
-- Renombrar un departamento o un área en cascada (fase 5 de docs/plan-catalogos-a-base.md).
--
-- Empleados y demás tablas guardan el departamento y el área como texto. Al renombrar, todo cambia
-- junto en una sola transacción: si algo falla, no cambia nada.
--
--   Departamento: employees, nuevo_ingreso, reglas_examen, preguntas_examen, profiles
--                 (departamento y departamentos), safety_findings.departments y safety_captures.
--   Área:         employees y nuevo_ingreso.
--
-- No se tocan los registros históricos (historial_examenes, employee_courses.departamento_empleado,
-- evaluaciones): conservan el nombre que tenían.
-- El texto guardado se compara sin acentos ni mayúsculas, así también se corrigen variantes
-- ("LOGISTICA" pasa al nombre nuevo igual que "LOGÍSTICA").
-- Solo dev (get_my_role() = 'dev'). Se puede volver a correr.
-- ============================================================
BEGIN;

CREATE OR REPLACE FUNCTION public.clave_catalogo(valor text)
RETURNS text
LANGUAGE SQL
IMMUTABLE
AS $$
  SELECT upper(translate(btrim(coalesce(valor, '')), 'ÁÉÍÓÚÜáéíóúü', 'AEIOUUaeiouu'));
$$;

CREATE OR REPLACE FUNCTION public.renombrar_departamento(p_id uuid, p_nombre text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  anterior text;
  nuevo text := upper(btrim(coalesce(p_nombre, '')));
  llave text;
BEGIN
  IF public.get_my_role() IS DISTINCT FROM 'dev' THEN
    RAISE EXCEPTION 'Solo dev puede renombrar departamentos' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF nuevo = '' THEN
    RAISE EXCEPTION 'Falta el nombre del departamento' USING ERRCODE = 'check_violation';
  END IF;

  SELECT name INTO anterior FROM public.departments WHERE id = p_id FOR UPDATE;
  IF anterior IS NULL THEN
    RAISE EXCEPTION 'El departamento no existe' USING ERRCODE = 'no_data_found';
  END IF;
  IF anterior = nuevo THEN
    RETURN;
  END IF;

  -- unique(name) avisa si ya hay otro con ese nombre (23505).
  UPDATE public.departments SET name = nuevo WHERE id = p_id;

  llave := public.clave_catalogo(anterior);
  UPDATE public.employees SET departamento = nuevo WHERE public.clave_catalogo(departamento) = llave;
  UPDATE public.nuevo_ingreso SET departamento = nuevo WHERE public.clave_catalogo(departamento) = llave;
  UPDATE public.reglas_examen SET departamento = nuevo WHERE public.clave_catalogo(departamento) = llave;
  UPDATE public.preguntas_examen SET departamento = nuevo WHERE public.clave_catalogo(departamento) = llave;
  UPDATE public.profiles SET departamento = nuevo WHERE public.clave_catalogo(departamento) = llave;
  UPDATE public.safety_captures SET department = nuevo WHERE public.clave_catalogo(department) = llave;

  -- Listas: se cambia el elemento y se conserva el orden.
  UPDATE public.profiles
  SET departamentos = ARRAY(
    SELECT CASE WHEN public.clave_catalogo(d) = llave THEN nuevo ELSE d END
    FROM unnest(departamentos) WITH ORDINALITY AS t(d, n) ORDER BY n)
  WHERE EXISTS (SELECT 1 FROM unnest(departamentos) d WHERE public.clave_catalogo(d) = llave);

  UPDATE public.safety_findings
  SET departments = ARRAY(
    SELECT CASE WHEN public.clave_catalogo(d) = llave THEN nuevo ELSE d END
    FROM unnest(departments) WITH ORDINALITY AS t(d, n) ORDER BY n)
  WHERE EXISTS (SELECT 1 FROM unnest(departments) d WHERE public.clave_catalogo(d) = llave);
END;
$$;

CREATE OR REPLACE FUNCTION public.renombrar_area(p_id uuid, p_nombre text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  anterior text;
  departamento_id uuid;
  nuevo text := upper(btrim(coalesce(p_nombre, '')));
  llave text;
BEGIN
  IF public.get_my_role() IS DISTINCT FROM 'dev' THEN
    RAISE EXCEPTION 'Solo dev puede renombrar áreas' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF nuevo = '' THEN
    RAISE EXCEPTION 'Falta el nombre del área' USING ERRCODE = 'check_violation';
  END IF;

  SELECT name, department_id INTO anterior, departamento_id FROM public.areas WHERE id = p_id FOR UPDATE;
  IF anterior IS NULL THEN
    RAISE EXCEPTION 'El área no existe' USING ERRCODE = 'no_data_found';
  END IF;
  IF anterior = nuevo THEN
    RETURN;
  END IF;

  -- unique(department_id, name) avisa si ya hay otra con ese nombre (23505).
  UPDATE public.areas SET name = nuevo WHERE id = p_id;

  -- Solo los empleados de ese departamento: dos departamentos pueden tener un área igual.
  llave := public.clave_catalogo(anterior);
  UPDATE public.employees e SET area = nuevo
  FROM public.departments d
  WHERE d.id = departamento_id
    AND public.clave_catalogo(e.departamento) = public.clave_catalogo(d.name)
    AND public.clave_catalogo(e.area) = llave;
  UPDATE public.nuevo_ingreso n SET area = nuevo
  FROM public.departments d
  WHERE d.id = departamento_id
    AND public.clave_catalogo(n.departamento) = public.clave_catalogo(d.name)
    AND public.clave_catalogo(n.area) = llave;
END;
$$;

REVOKE ALL ON FUNCTION public.renombrar_departamento(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.renombrar_area(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.renombrar_departamento(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.renombrar_area(uuid, text) TO authenticated;

COMMIT;
