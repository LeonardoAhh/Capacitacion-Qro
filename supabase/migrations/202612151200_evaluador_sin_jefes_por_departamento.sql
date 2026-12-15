-- Una cuenta evaluadora compartida con un departamento asignado ya no ve a los jefes de ese
-- departamento (department_heads, ligados por número): el jefe suele usar esa misma cuenta y
-- se podía evaluar a sí mismo. Las asignaciones individuales no cambian: para que una cuenta
-- (p. ej. Gerencia) evalúe a un jefe, se le asigna esa persona en Asignaciones.
-- Igual que la función vigente (20261017_evaluator_assignments.sql con los roles que le agregaron
-- 202611211000 y 202611211100) salvo el bloque marcado.

CREATE OR REPLACE FUNCTION public.can_evaluate_employee(p_numero text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
  v_departamentos text[];
  v_new_id uuid;
  v_new_department text;
  v_contract text;
  v_employee_id uuid;
  v_employee_department text;
  v_department text;
BEGIN
  IF auth.uid() IS NULL OR nullif(btrim(p_numero), '') IS NULL THEN
    RETURN false;
  END IF;

  SELECT role, departamentos INTO v_role, v_departamentos
  FROM public.profiles WHERE user_id = auth.uid() LIMIT 1;

  -- Lista vigente tras 202611211000 (analista) y 202611211100 (auxiliar); debe coincidir con lib/constants/roles.ts.
  IF v_role IN ('dev', 'analista', 'admin', 'auxiliar') THEN
    RETURN true;
  END IF;
  IF v_role IS DISTINCT FROM 'evaluador' THEN
    RETURN false;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.evaluator_employee_assignments
    WHERE evaluator_user_id = auth.uid() AND numero_empleado = p_numero
  ) AND (
    EXISTS (SELECT 1 FROM public.employees WHERE numero = p_numero)
    OR EXISTS (SELECT 1 FROM public.nuevo_ingreso WHERE numero = p_numero)
  ) THEN
    RETURN true;
  END IF;

  IF coalesce(cardinality(v_departamentos), 0) = 0 THEN
    RETURN false;
  END IF;

  SELECT id, departamento, tipo_contrato
    INTO v_new_id, v_new_department, v_contract
    FROM public.nuevo_ingreso WHERE numero = p_numero LIMIT 1;
  SELECT id, departamento
    INTO v_employee_id, v_employee_department
    FROM public.employees WHERE numero = p_numero LIMIT 1;

  -- A current trial contract wins over an older copy in employees.
  IF v_new_id IS NOT NULL AND v_contract IS DISTINCT FROM 'Indeterminado' THEN
    v_department := v_new_department;
  ELSIF v_employee_id IS NOT NULL THEN
    v_department := v_employee_department;
  ELSE
    v_department := v_new_department;
  END IF;

  IF nullif(public.evaluator_normalize_department(v_department), '') IS NULL THEN
    RETURN false;
  END IF;

  -- Nuevo: el jefe de un departamento no entra por la asignación de ese departamento.
  IF EXISTS (
    SELECT 1
    FROM public.department_heads h
    JOIN public.departments d ON d.id = h.department_id
    JOIN unnest(v_departamentos) AS grant_department
      ON public.evaluator_normalize_department(grant_department) = public.evaluator_normalize_department(d.name)
    WHERE h.numero_empleado = p_numero
  ) THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM unnest(v_departamentos) AS grant_department
    WHERE public.evaluator_normalize_department(grant_department)
      = public.evaluator_normalize_department(v_department)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.can_evaluate_employee(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_evaluate_employee(text) TO authenticated;
