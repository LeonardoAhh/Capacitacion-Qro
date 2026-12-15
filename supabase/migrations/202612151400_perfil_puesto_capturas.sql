-- Perfil de Puesto (Plantilla › menú del empleado › Perfil de Puesto): una captura por empleado.
-- Se captura una sola vez; después solo el rol dev real (mi_rol(), no analista ni admin) la corrige o borra.
-- Los requisitos se guardan con su peso tal como estaban al capturar, para que cambiar el perfil
-- en el código (lib/perfil-puesto/perfiles.ts) no altere capturas anteriores.
BEGIN;

CREATE TABLE IF NOT EXISTS public.perfil_puesto_capturas (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero_empleado  text NOT NULL UNIQUE CHECK (length(btrim(numero_empleado)) > 0),
  -- Puesto del empleado al capturar y perfil usado ("OPERADOR DE MAQUINA").
  puesto           text NOT NULL,
  perfil           text NOT NULL,
  -- [{ "seccion": "...", "requisito": "...", "peso": 30, "cumple": true }, ...]
  requisitos       jsonb NOT NULL CHECK (jsonb_typeof(requisitos) = 'array'),
  porcentaje       integer NOT NULL CHECK (porcentaje BETWEEN 0 AND 100),
  aprobatorio      integer NOT NULL CHECK (aprobatorio BETWEEN 0 AND 100),
  comentarios      text NOT NULL DEFAULT '',
  capturado_por    uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
  capturado_en     timestamptz NOT NULL DEFAULT now(),
  actualizado_en   timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.perfil_puesto_capturas ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.perfil_puesto_capturas TO authenticated;

-- Leen y capturan quienes abren /perfil-puesto: dev, analista y admin (get_my_role() los da como 'dev').
DROP POLICY IF EXISTS perfil_puesto_capturas_select ON public.perfil_puesto_capturas;
CREATE POLICY perfil_puesto_capturas_select ON public.perfil_puesto_capturas
  FOR SELECT TO authenticated USING (public.get_my_role() = 'dev');

DROP POLICY IF EXISTS perfil_puesto_capturas_insert ON public.perfil_puesto_capturas;
CREATE POLICY perfil_puesto_capturas_insert ON public.perfil_puesto_capturas
  FOR INSERT TO authenticated
  WITH CHECK (public.get_my_role() = 'dev' AND capturado_por = auth.uid());

-- Corregir o borrar: solo el dev real.
DROP POLICY IF EXISTS perfil_puesto_capturas_update ON public.perfil_puesto_capturas;
CREATE POLICY perfil_puesto_capturas_update ON public.perfil_puesto_capturas
  FOR UPDATE TO authenticated
  USING (public.mi_rol() = 'dev')
  WITH CHECK (public.mi_rol() = 'dev');

DROP POLICY IF EXISTS perfil_puesto_capturas_delete ON public.perfil_puesto_capturas;
CREATE POLICY perfil_puesto_capturas_delete ON public.perfil_puesto_capturas
  FOR DELETE TO authenticated USING (public.mi_rol() = 'dev');

-- Al corregir no cambia quién ni cuándo se capturó.
CREATE OR REPLACE FUNCTION public.perfil_puesto_capturas_al_editar()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.capturado_por := OLD.capturado_por;
  NEW.capturado_en := OLD.capturado_en;
  NEW.numero_empleado := OLD.numero_empleado;
  NEW.actualizado_en := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS perfil_puesto_capturas_al_editar_trg ON public.perfil_puesto_capturas;
CREATE TRIGGER perfil_puesto_capturas_al_editar_trg
  BEFORE UPDATE ON public.perfil_puesto_capturas
  FOR EACH ROW EXECUTE FUNCTION public.perfil_puesto_capturas_al_editar();

COMMIT;
