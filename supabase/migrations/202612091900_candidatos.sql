-- ============================================================
-- Candidatos (Reclutamiento), traídos de rys (/candidates).
--
--   candidatos          Quién aplicó, a qué puesto, en qué etapa va, con qué reclutador, su cita
--                       y, al contratarlo, con qué número de empleado quedó.
--   reclutadores        + nombre_pase: cómo aparece en el pase de entrevista ("Lic. Ana López").
--
-- Leer, capturar, editar y contratar: Reclutamiento (dev, admin, analista). Borrar: solo dev.
-- La sección de rys es el área de cp y el área de rys, el departamento.
-- Corre después de 202612091800_indicadores_reclutamiento.sql. Se puede volver a correr.
-- ============================================================
BEGIN;

ALTER TABLE public.reclutadores ADD COLUMN IF NOT EXISTS nombre_pase text;

CREATE TABLE IF NOT EXISTS public.candidatos (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre             text NOT NULL CHECK (length(btrim(nombre)) > 0),
  telefono           text,
  email              text,
  fuente             text,
  departamento       text,
  area               text,
  puesto             text NOT NULL CHECK (length(btrim(puesto)) > 0),
  -- 'baja' solo llega de rys (contratados que ya salieron); en cp no se elige.
  etapa              text NOT NULL DEFAULT 'entrevista' CHECK (etapa IN (
    'entrevista', 'entrega_documentos', 'faltan_documentos', 'feedback_pendiente',
    'contratado', 'rechazado', 'no_asistio', 'baja'
  )),
  reclutador_id      uuid REFERENCES public.reclutadores(id) ON DELETE SET NULL,
  fecha_aplicacion   date NOT NULL DEFAULT current_date,
  fecha_cita         date,
  fecha_contratacion date,
  numero_empleado    text,
  creado_por         uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS candidatos_etapa_idx ON public.candidatos (etapa);
CREATE INDEX IF NOT EXISTS candidatos_fecha_cita_idx ON public.candidatos (fecha_cita);

DROP TRIGGER IF EXISTS candidatos_updated_at ON public.candidatos;
CREATE TRIGGER candidatos_updated_at BEFORE UPDATE ON public.candidatos
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE public.candidatos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.candidatos FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.candidatos TO authenticated;

DROP POLICY IF EXISTS candidatos_select ON public.candidatos;
CREATE POLICY candidatos_select ON public.candidatos FOR SELECT TO authenticated USING (public.puede_usar_reclutamiento());
DROP POLICY IF EXISTS candidatos_insert ON public.candidatos;
CREATE POLICY candidatos_insert ON public.candidatos FOR INSERT TO authenticated WITH CHECK (public.puede_usar_reclutamiento());
DROP POLICY IF EXISTS candidatos_update ON public.candidatos;
CREATE POLICY candidatos_update ON public.candidatos FOR UPDATE TO authenticated
  USING (public.puede_usar_reclutamiento()) WITH CHECK (public.puede_usar_reclutamiento());
DROP POLICY IF EXISTS candidatos_delete ON public.candidatos;
CREATE POLICY candidatos_delete ON public.candidatos FOR DELETE TO authenticated USING (public.mi_rol() = 'dev');

COMMIT;
