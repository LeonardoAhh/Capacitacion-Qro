-- Firma en pantalla de las evaluaciones de desempeño (RG-ADM-062 / RG-ADM-063).
-- Convive con el formato impreso: firmar es opcional mientras se autoriza el cambio.
-- Evaluador y evaluado firman en el equipo del evaluador al guardar; Recursos Humanos firma en
-- Cumplimiento. Con las firmas de evaluador y evaluado la evaluación queda cerrada: para
-- corregirla hay que quitar las firmas.
-- Requiere 20261017_evaluator_assignments.sql (can_evaluate_employee).

CREATE TABLE IF NOT EXISTS public.desempeno_firmas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  evaluacion_id uuid NOT NULL REFERENCES public.evaluaciones_desempeno(id) ON DELETE CASCADE,
  rol text NOT NULL CHECK (rol IN ('evaluador', 'evaluado', 'rh')),
  -- Nombre de quien firma, como aparece en el formato.
  nombre text NOT NULL CHECK (char_length(nombre) BETWEEN 1 AND 200),
  -- Trazo de la firma como SVG (solo trazos, sin texto ni scripts; se muestra como imagen).
  firma text NOT NULL CHECK (char_length(firma) <= 100000 AND firma LIKE '<svg%'),
  -- Usuario del sistema en cuyo equipo se tomó la firma.
  tomada_por uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (evaluacion_id, rol)
);

CREATE INDEX IF NOT EXISTS desempeno_firmas_evaluacion_idx ON public.desempeno_firmas (evaluacion_id);

ALTER TABLE public.desempeno_firmas ENABLE ROW LEVEL SECURITY;

-- Ve las firmas quien puede ver la evaluación.
DROP POLICY IF EXISTS desempeno_firmas_select ON public.desempeno_firmas;
CREATE POLICY desempeno_firmas_select ON public.desempeno_firmas
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.evaluaciones_desempeno e
    WHERE e.id = evaluacion_id AND public.can_evaluate_employee(e.numero_empleado)
  ));

-- Evaluador y evaluado: quien puede capturar evaluaciones de esa persona.
-- Recursos Humanos: el mismo rol que marca el físico recibido en Cumplimiento.
DROP POLICY IF EXISTS desempeno_firmas_insert ON public.desempeno_firmas;
CREATE POLICY desempeno_firmas_insert ON public.desempeno_firmas
  FOR INSERT TO authenticated
  WITH CHECK (
    (tomada_por IS NULL OR tomada_por = auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.evaluaciones_desempeno e
      WHERE e.id = evaluacion_id AND public.can_evaluate_employee(e.numero_empleado)
    )
    AND CASE rol
      WHEN 'rh' THEN public.get_my_role() = 'dev'
      ELSE public.get_my_role() IN ('dev', 'evaluador')
    END
  );

-- Quitar firmas (para corregir la evaluación): el mismo rol que puede editarla.
DROP POLICY IF EXISTS desempeno_firmas_delete ON public.desempeno_firmas;
CREATE POLICY desempeno_firmas_delete ON public.desempeno_firmas
  FOR DELETE TO authenticated USING (public.get_my_role() = 'dev');

-- Candado: con las firmas de evaluador y evaluado la evaluación no se puede cambiar.
CREATE OR REPLACE FUNCTION public.desempeno_bloquear_firmada()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF (SELECT count(*) FROM public.desempeno_firmas
      WHERE evaluacion_id = OLD.id AND rol IN ('evaluador', 'evaluado')) = 2 THEN
    RAISE EXCEPTION 'Evaluación firmada: quita las firmas para corregirla'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS desempeno_bloquear_firmada ON public.evaluaciones_desempeno;
CREATE TRIGGER desempeno_bloquear_firmada
  BEFORE UPDATE ON public.evaluaciones_desempeno
  FOR EACH ROW EXECUTE FUNCTION public.desempeno_bloquear_firmada();
