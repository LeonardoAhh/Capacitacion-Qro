-- ============================================================
-- Catálogos de la organización en la base (fase 1 de docs/plan-catalogos-a-base.md).
--
--   departments       + activo
--   areas             Áreas de cada departamento.
--   positions         + tipo_desempeno (operativo, administrativo o jefe) y activo
--   department_heads  Jefes de cada departamento.
--   evaluator_groups  Grupos de evaluadores; sin departamento = grupo general.
--   evaluators        Evaluadores de cada grupo y el puesto que firma la evaluación.
--
-- Jefes y evaluadores se ligan al empleado por su número (employees.numero), como texto
-- igual que el resto del esquema: el nombre se lee del empleado y un cambio de nombre o
-- de puesto no rompe nada.
--
-- Leer: cualquier usuario con sesión. Escribir: dev, admin y analista (get_my_role() = 'dev').
-- Se puede volver a correr.
-- ============================================================
BEGIN;

-- ─── 1. Departamentos y puestos: columnas nuevas ─────────────────
ALTER TABLE public.departments
  ADD COLUMN IF NOT EXISTS activo boolean NOT NULL DEFAULT true;

ALTER TABLE public.positions
  ADD COLUMN IF NOT EXISTS activo boolean NOT NULL DEFAULT true,
  -- Vacío mientras no se asigne: la app usa las palabras clave del puesto como respaldo.
  ADD COLUMN IF NOT EXISTS tipo_desempeno text
    CHECK (tipo_desempeno IN ('operativo', 'administrativo', 'jefe'));

-- ─── 2. Áreas ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (department_id, name)
);

-- ─── 3. Jefes de departamento ────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.department_heads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  numero_empleado text NOT NULL CHECK (length(btrim(numero_empleado)) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (department_id, numero_empleado)
);

-- ─── 4. Grupos de evaluadores ────────────────────────────────────
-- No se puede borrar un departamento que tenga un grupo: si se soltara, el grupo
-- pasaría a evaluar a todos los departamentos sin que nadie lo decida.
CREATE TABLE IF NOT EXISTS public.evaluator_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (length(btrim(name)) > 0),
  department_id uuid REFERENCES public.departments(id) ON DELETE RESTRICT,
  orden integer NOT NULL DEFAULT 0 CHECK (orden >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ─── 5. Evaluadores ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.evaluators (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.evaluator_groups(id) ON DELETE CASCADE,
  numero_empleado text NOT NULL CHECK (length(btrim(numero_empleado)) > 0),
  -- Puesto con el que firma; se copia a la evaluación al guardarla.
  puesto text,
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (group_id, numero_empleado)
);

CREATE INDEX IF NOT EXISTS areas_department_id_idx ON public.areas (department_id);
CREATE INDEX IF NOT EXISTS department_heads_numero_idx ON public.department_heads (numero_empleado);
CREATE INDEX IF NOT EXISTS evaluator_groups_department_id_idx ON public.evaluator_groups (department_id);
CREATE INDEX IF NOT EXISTS evaluators_numero_idx ON public.evaluators (numero_empleado);

-- ─── 6. Permisos ─────────────────────────────────────────────────
DO $$
DECLARE
  tabla text;
BEGIN
  FOREACH tabla IN ARRAY ARRAY['areas', 'department_heads', 'evaluator_groups', 'evaluators']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tabla);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', tabla);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', tabla);

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tabla || '_select', tabla);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tabla || '_insert', tabla);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tabla || '_update', tabla);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tabla || '_delete', tabla);

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (true)',
      tabla || '_select', tabla);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (public.get_my_role() = ''dev'')',
      tabla || '_insert', tabla);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (public.get_my_role() = ''dev'') WITH CHECK (public.get_my_role() = ''dev'')',
      tabla || '_update', tabla);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING (public.get_my_role() = ''dev'')',
      tabla || '_delete', tabla);
  END LOOP;
END;
$$;

COMMIT;
