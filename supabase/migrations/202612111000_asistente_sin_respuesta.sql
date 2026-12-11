-- Preguntas que el asistente no supo contestar: ningún tema de herramientas coincidió, una
-- herramienta falló o la respuesta no llegó. Solo dev las lee (Ajustes › Avanzado); cada cuenta
-- inserta las suyas desde /api/asistente. Se guardan 90 días.

CREATE TABLE IF NOT EXISTS public.asistente_sin_respuesta (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creado_en timestamptz NOT NULL DEFAULT now(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  pregunta text NOT NULL CHECK (char_length(pregunta) BETWEEN 1 AND 500),
  pantalla text NOT NULL DEFAULT '/' CHECK (char_length(pantalla) <= 200),
  motivo text NOT NULL CHECK (motivo IN ('sin_tema', 'herramienta_fallo', 'sin_respuesta')),
  detalle text CHECK (char_length(detalle) <= 200)
);

CREATE INDEX IF NOT EXISTS asistente_sin_respuesta_creado_en_idx ON public.asistente_sin_respuesta (creado_en DESC);

ALTER TABLE public.asistente_sin_respuesta ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.asistente_sin_respuesta FROM PUBLIC, anon;
GRANT SELECT, INSERT ON public.asistente_sin_respuesta TO authenticated;

DROP POLICY IF EXISTS asistente_sin_respuesta_insert ON public.asistente_sin_respuesta;
CREATE POLICY asistente_sin_respuesta_insert ON public.asistente_sin_respuesta
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

-- mi_rol(): el rol real de profiles (get_my_role() trata a admin y analista como dev).
DROP POLICY IF EXISTS asistente_sin_respuesta_select ON public.asistente_sin_respuesta;
CREATE POLICY asistente_sin_respuesta_select ON public.asistente_sin_respuesta
  FOR SELECT TO authenticated USING (public.mi_rol() = 'dev');

-- Al registrar una nueva, se borran las de más de 90 días: sin tarea programada.
CREATE OR REPLACE FUNCTION public.asistente_sin_respuesta_limpiar()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.asistente_sin_respuesta WHERE creado_en < now() - interval '90 days';
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS asistente_sin_respuesta_limpiar ON public.asistente_sin_respuesta;
CREATE TRIGGER asistente_sin_respuesta_limpiar
  AFTER INSERT ON public.asistente_sin_respuesta
  FOR EACH STATEMENT EXECUTE FUNCTION public.asistente_sin_respuesta_limpiar();
