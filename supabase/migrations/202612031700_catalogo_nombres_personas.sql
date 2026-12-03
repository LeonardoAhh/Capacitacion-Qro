-- Nombres de jefes y evaluadores ligados por número de empleado.
--
-- Las cuentas de evaluador solo ven en employees a las personas que tienen asignadas
-- (can_evaluate_employee), así que no encontraban el nombre de un evaluador o jefe guardado
-- por número y ese grupo desaparecía de la lista "Evaluador". Esta función devuelve solo
-- número y nombre de quienes están en evaluators o department_heads; el resto de Plantilla
-- sigue protegido por RLS.

CREATE OR REPLACE FUNCTION public.catalogo_nombres_personas()
RETURNS TABLE (numero text, nombre text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT e.numero, e.nombre
  FROM public.employees e
  WHERE e.numero IN (
    SELECT numero_empleado FROM public.evaluators WHERE numero_empleado IS NOT NULL
    UNION
    SELECT numero_empleado FROM public.department_heads WHERE numero_empleado IS NOT NULL
  );
$$;

REVOKE ALL ON FUNCTION public.catalogo_nombres_personas() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.catalogo_nombres_personas() TO authenticated;
