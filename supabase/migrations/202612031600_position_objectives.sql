-- ============================================================
-- Objetivos SMART por puesto y año en Supabase.
--
--   position_objectives  Plantilla de objetivos SMART de cada puesto por año
--                        (2026, 2027, ...). Al evaluar un periodo (p. ej.
--                        DIC-MAY 2027), la app toma el año del periodo y, si
--                        el puesto aún no tiene registros de ese año, hereda
--                        automáticamente el año anterior más reciente.
--
-- Leer: cualquier usuario con sesión (incluye evaluadores).
-- Escribir: dev, admin y analista (public.get_my_role() = 'dev').
-- Idempotente: se puede volver a correr sin error.
-- ============================================================
BEGIN;

CREATE TABLE IF NOT EXISTS public.position_objectives (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  position_id uuid NOT NULL REFERENCES public.positions(id) ON DELETE CASCADE,
  anio integer NOT NULL CHECK (anio BETWEEN 2020 AND 2100),
  numero integer NOT NULL CHECK (numero >= 1),
  descripcion text NOT NULL CHECK (length(btrim(descripcion)) > 0),
  resultado text NOT NULL DEFAULT '100%' CHECK (length(btrim(resultado)) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (position_id, anio, numero)
);

CREATE INDEX IF NOT EXISTS position_objectives_position_anio_idx
  ON public.position_objectives (position_id, anio, numero);

CREATE INDEX IF NOT EXISTS position_objectives_anio_idx
  ON public.position_objectives (anio);

CREATE OR REPLACE FUNCTION public.position_objectives_touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS position_objectives_updated_at ON public.position_objectives;
CREATE TRIGGER position_objectives_updated_at
  BEFORE UPDATE ON public.position_objectives
  FOR EACH ROW
  EXECUTE FUNCTION public.position_objectives_touch_updated_at();

ALTER TABLE public.position_objectives ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.position_objectives FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.position_objectives TO authenticated;

DROP POLICY IF EXISTS position_objectives_select ON public.position_objectives;
DROP POLICY IF EXISTS position_objectives_insert ON public.position_objectives;
DROP POLICY IF EXISTS position_objectives_update ON public.position_objectives;
DROP POLICY IF EXISTS position_objectives_delete ON public.position_objectives;

CREATE POLICY position_objectives_select
  ON public.position_objectives
  FOR SELECT TO authenticated
  USING (true);

CREATE POLICY position_objectives_insert
  ON public.position_objectives
  FOR INSERT TO authenticated
  WITH CHECK (public.get_my_role() = 'dev');

CREATE POLICY position_objectives_update
  ON public.position_objectives
  FOR UPDATE TO authenticated
  USING (public.get_my_role() = 'dev')
  WITH CHECK (public.get_my_role() = 'dev');

CREATE POLICY position_objectives_delete
  ON public.position_objectives
  FOR DELETE TO authenticated
  USING (public.get_my_role() = 'dev');

COMMIT;
