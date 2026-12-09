-- ============================================================
-- Tabulador de sueldos (Reclutamiento), traído de rys (/overview/tabulador).
--
--   tabulador_sueldos  Por año y tipo (sindicalizado o no): área, puesto, sueldo diario y mensual,
--                      tal como los da RH (el mensual no siempre es diario × 365/12).
--
-- Leer: Reclutamiento (dev, admin, analista). Escribir: solo dev.
-- Los montos NO van en este archivo: se copian de rys con scripts/migrar-rys/tabulador.mjs.
-- Corre después de 202612091200_reportes_diarios.sql (puede_usar_reclutamiento) y de
-- 202612091800_indicadores_reclutamiento.sql (mi_rol). Se puede volver a correr.
-- ============================================================
BEGIN;

CREATE TABLE IF NOT EXISTS public.tabulador_sueldos (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  anio           integer NOT NULL CHECK (anio BETWEEN 2000 AND 2100),
  tipo           text NOT NULL CHECK (tipo IN ('sindicalizado', 'no_sindicalizado')),
  area           text NOT NULL CHECK (length(btrim(area)) > 0),
  puesto         text NOT NULL CHECK (length(btrim(puesto)) > 0),
  sueldo_diario  numeric(12, 2) NOT NULL CHECK (sueldo_diario >= 0),
  sueldo_mensual numeric(12, 2) NOT NULL CHECK (sueldo_mensual >= 0),
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
-- Un puesto una vez por área, tipo y año (sin importar acentos ni mayúsculas).
CREATE UNIQUE INDEX IF NOT EXISTS tabulador_sueldos_unico
  ON public.tabulador_sueldos (anio, tipo, public.clave_catalogo(area), public.clave_catalogo(puesto));

DROP TRIGGER IF EXISTS tabulador_sueldos_updated_at ON public.tabulador_sueldos;
CREATE TRIGGER tabulador_sueldos_updated_at BEFORE UPDATE ON public.tabulador_sueldos
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE public.tabulador_sueldos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tabulador_sueldos FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tabulador_sueldos TO authenticated;

DROP POLICY IF EXISTS tabulador_sueldos_select ON public.tabulador_sueldos;
CREATE POLICY tabulador_sueldos_select ON public.tabulador_sueldos
  FOR SELECT TO authenticated USING (public.puede_usar_reclutamiento());
DROP POLICY IF EXISTS tabulador_sueldos_escribir ON public.tabulador_sueldos;
CREATE POLICY tabulador_sueldos_escribir ON public.tabulador_sueldos
  FOR ALL TO authenticated USING (public.mi_rol() = 'dev') WITH CHECK (public.mi_rol() = 'dev');

COMMIT;
