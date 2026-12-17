-- Analista captura tallas y corte de playera en el alta y en la ficha del empleado: el corte decide
-- su zona de lockers (Producción Hombres o Mujeres). Puede ver, crear y cambiar tallas; borrar
-- sigue siendo de Lockers y Uniformes. Stock y entregas de uniformes no cambian.
-- puede_asignar_lockers() (202612171300) = quien gestiona lockers + analista.

DROP POLICY IF EXISTS uniform_sizes_select ON public.employee_uniform_sizes;
CREATE POLICY uniform_sizes_select ON public.employee_uniform_sizes
  FOR SELECT TO authenticated USING (public.puede_asignar_lockers());
DROP POLICY IF EXISTS uniform_sizes_insert ON public.employee_uniform_sizes;
CREATE POLICY uniform_sizes_insert ON public.employee_uniform_sizes
  FOR INSERT TO authenticated WITH CHECK (public.puede_asignar_lockers());
DROP POLICY IF EXISTS uniform_sizes_update ON public.employee_uniform_sizes;
CREATE POLICY uniform_sizes_update ON public.employee_uniform_sizes
  FOR UPDATE TO authenticated
  USING (public.puede_asignar_lockers())
  WITH CHECK (public.puede_asignar_lockers());
