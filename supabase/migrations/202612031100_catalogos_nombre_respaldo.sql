-- ============================================================
-- Jefes y evaluadores que no están en Plantilla (p. ej. personal de otra planta).
--
-- Se guarda su nombre en lugar del número de empleado. Cada fila lleva uno de los dos,
-- nunca ambos: si la persona está en Plantilla, se liga por número.
-- Se puede volver a correr.
-- ============================================================
BEGIN;

ALTER TABLE public.department_heads
  ALTER COLUMN numero_empleado DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS nombre text CHECK (length(btrim(nombre)) > 0);

ALTER TABLE public.evaluators
  ALTER COLUMN numero_empleado DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS nombre text CHECK (length(btrim(nombre)) > 0);

ALTER TABLE public.department_heads DROP CONSTRAINT IF EXISTS department_heads_numero_o_nombre;
ALTER TABLE public.department_heads
  ADD CONSTRAINT department_heads_numero_o_nombre CHECK (num_nonnulls(numero_empleado, nombre) = 1);

ALTER TABLE public.evaluators DROP CONSTRAINT IF EXISTS evaluators_numero_o_nombre;
ALTER TABLE public.evaluators
  ADD CONSTRAINT evaluators_numero_o_nombre CHECK (num_nonnulls(numero_empleado, nombre) = 1);

-- La misma persona por nombre solo una vez por departamento o por grupo.
CREATE UNIQUE INDEX IF NOT EXISTS department_heads_nombre_unico
  ON public.department_heads (department_id, nombre) WHERE nombre IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS evaluators_nombre_unico
  ON public.evaluators (group_id, nombre) WHERE nombre IS NOT NULL;

COMMIT;
