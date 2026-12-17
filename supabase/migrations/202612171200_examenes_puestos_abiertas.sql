-- Banco de exámenes: preguntas abiertas y preguntas ligadas a puestos.
--   · tipo 'opcion' (las de siempre: tres opciones y respuesta correcta) o 'abierta' (respuesta
--     esperada como guía para quien califica; la calificación sigue siendo de 0 a 100 a mano).
--   · Una pregunta sin puestos es general de su departamento; con puestos, solo sale en exámenes
--     de empleados con esos puestos (como position_courses liga cursos a puestos).
BEGIN;

ALTER TABLE public.preguntas_examen
  ADD COLUMN IF NOT EXISTS tipo text NOT NULL DEFAULT 'opcion',
  ADD COLUMN IF NOT EXISTS respuesta_esperada text;

ALTER TABLE public.preguntas_examen
  ALTER COLUMN opcion_a DROP NOT NULL,
  ALTER COLUMN opcion_b DROP NOT NULL,
  ALTER COLUMN opcion_c DROP NOT NULL,
  ALTER COLUMN respuesta_correcta DROP NOT NULL;

-- Cada tipo con lo suyo. NOT VALID: no revisa las filas que ya existen (todas son de opción).
ALTER TABLE public.preguntas_examen
  ADD CONSTRAINT preguntas_examen_tipo_check CHECK (tipo IN ('opcion', 'abierta')),
  ADD CONSTRAINT preguntas_examen_tipo_completo CHECK (
    (tipo = 'opcion' AND opcion_a IS NOT NULL AND opcion_b IS NOT NULL AND opcion_c IS NOT NULL AND respuesta_correcta IS NOT NULL)
    OR (tipo = 'abierta' AND respuesta_esperada IS NOT NULL)
  ) NOT VALID;

CREATE TABLE IF NOT EXISTS public.preguntas_examen_puestos (
  pregunta_id uuid NOT NULL REFERENCES public.preguntas_examen(id) ON DELETE CASCADE,
  position_id uuid NOT NULL REFERENCES public.positions(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (pregunta_id, position_id)
);

CREATE INDEX IF NOT EXISTS preguntas_examen_puestos_position_id_idx ON public.preguntas_examen_puestos(position_id);

-- Mismo acceso que el banco y las reglas de examen: la app limita la edición por rol.
ALTER TABLE public.preguntas_examen_puestos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "preguntas_examen_puestos_select" ON public.preguntas_examen_puestos FOR SELECT TO authenticated USING (true);
CREATE POLICY "preguntas_examen_puestos_insert" ON public.preguntas_examen_puestos FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "preguntas_examen_puestos_delete" ON public.preguntas_examen_puestos FOR DELETE TO authenticated USING (true);

COMMIT;
