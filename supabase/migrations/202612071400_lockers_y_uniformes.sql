-- Lockers, tallas de uniforme por empleado y stock de uniformes (Seguridad e Higiene).
-- Al dar de baja un empleado (DELETE en employees), su locker pasa automático a disponible
-- (ON DELETE SET NULL) y sus tallas se limpian (ON DELETE CASCADE).

CREATE TABLE IF NOT EXISTS public.lockers (
  numero      TEXT PRIMARY KEY CHECK (char_length(btrim(numero)) > 0),
  employee_id UUID UNIQUE REFERENCES public.employees(id) ON DELETE SET NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by  UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS lockers_employee_idx ON public.lockers(employee_id);

CREATE TABLE IF NOT EXISTS public.employee_uniform_sizes (
  employee_id   UUID PRIMARY KEY REFERENCES public.employees(id) ON DELETE CASCADE,
  talla_playera TEXT,
  talla_calzado TEXT,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by    UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.uniform_stock (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  articulo   TEXT NOT NULL CHECK (char_length(btrim(articulo)) > 0),
  talla      TEXT NOT NULL CHECK (char_length(btrim(talla)) > 0),
  cantidad   INTEGER NOT NULL DEFAULT 0 CHECK (cantidad >= 0),
  minimo     INTEGER NOT NULL DEFAULT 0 CHECK (minimo >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uniform_stock_articulo_talla_uidx
  ON public.uniform_stock (lower(btrim(articulo)), lower(btrim(talla)));

ALTER TABLE public.lockers                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_uniform_sizes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.uniform_stock          ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.lockers                TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.employee_uniform_sizes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.uniform_stock          TO authenticated;

-- Garantiza lectura de plantilla para EHS (permissive OR con employees_select).
DROP POLICY IF EXISTS employees_select_ehs ON public.employees;
CREATE POLICY employees_select_ehs ON public.employees
  FOR SELECT TO authenticated
  USING (public.puede_gestionar_seguridad());

DROP POLICY IF EXISTS lockers_read   ON public.lockers;
DROP POLICY IF EXISTS lockers_insert ON public.lockers;
DROP POLICY IF EXISTS lockers_update ON public.lockers;
DROP POLICY IF EXISTS lockers_delete ON public.lockers;

CREATE POLICY lockers_read ON public.lockers
  FOR SELECT TO authenticated USING (public.puede_gestionar_seguridad());
CREATE POLICY lockers_insert ON public.lockers
  FOR INSERT TO authenticated WITH CHECK (public.puede_gestionar_seguridad());
CREATE POLICY lockers_update ON public.lockers
  FOR UPDATE TO authenticated
  USING (public.puede_gestionar_seguridad())
  WITH CHECK (public.puede_gestionar_seguridad());
CREATE POLICY lockers_delete ON public.lockers
  FOR DELETE TO authenticated USING (public.puede_gestionar_seguridad());

DROP POLICY IF EXISTS employee_uniform_sizes_read   ON public.employee_uniform_sizes;
DROP POLICY IF EXISTS employee_uniform_sizes_insert ON public.employee_uniform_sizes;
DROP POLICY IF EXISTS employee_uniform_sizes_update ON public.employee_uniform_sizes;
DROP POLICY IF EXISTS employee_uniform_sizes_delete ON public.employee_uniform_sizes;

CREATE POLICY employee_uniform_sizes_read ON public.employee_uniform_sizes
  FOR SELECT TO authenticated USING (public.puede_gestionar_seguridad());
CREATE POLICY employee_uniform_sizes_insert ON public.employee_uniform_sizes
  FOR INSERT TO authenticated WITH CHECK (public.puede_gestionar_seguridad());
CREATE POLICY employee_uniform_sizes_update ON public.employee_uniform_sizes
  FOR UPDATE TO authenticated
  USING (public.puede_gestionar_seguridad())
  WITH CHECK (public.puede_gestionar_seguridad());
CREATE POLICY employee_uniform_sizes_delete ON public.employee_uniform_sizes
  FOR DELETE TO authenticated USING (public.puede_gestionar_seguridad());

DROP POLICY IF EXISTS uniform_stock_read   ON public.uniform_stock;
DROP POLICY IF EXISTS uniform_stock_insert ON public.uniform_stock;
DROP POLICY IF EXISTS uniform_stock_update ON public.uniform_stock;
DROP POLICY IF EXISTS uniform_stock_delete ON public.uniform_stock;

CREATE POLICY uniform_stock_read ON public.uniform_stock
  FOR SELECT TO authenticated USING (public.puede_gestionar_seguridad());
CREATE POLICY uniform_stock_insert ON public.uniform_stock
  FOR INSERT TO authenticated WITH CHECK (public.puede_gestionar_seguridad());
CREATE POLICY uniform_stock_update ON public.uniform_stock
  FOR UPDATE TO authenticated
  USING (public.puede_gestionar_seguridad())
  WITH CHECK (public.puede_gestionar_seguridad());
CREATE POLICY uniform_stock_delete ON public.uniform_stock
  FOR DELETE TO authenticated USING (public.puede_gestionar_seguridad());
