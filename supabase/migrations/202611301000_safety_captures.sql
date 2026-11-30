-- Fotos del recorrido (Walk Capture): se toman en el celular y en la PC se convierten en
-- hallazgos. Bandeja compartida por el equipo de Seguridad e Higiene.
-- Las fotos viven en el bucket safety-findings (carpeta del usuario/capturas/), así que
-- usan las políticas de storage que ya tienen los hallazgos y, al usarse, su ruta pasa
-- tal cual a evidence_paths del hallazgo, sin copiar el archivo.

CREATE TABLE public.safety_captures (
  -- Lo genera el teléfono (es el mismo id local): reintentar la subida no duplica filas.
  id uuid PRIMARY KEY,
  photo_path text NOT NULL UNIQUE,
  department text NOT NULL CHECK (length(btrim(department)) > 0),
  taken_at timestamptz NOT NULL CHECK (taken_at <= now() + interval '10 minutes'),
  status text NOT NULL DEFAULT 'pendiente' CHECK (status IN ('pendiente', 'usada')),
  -- Al borrar el hallazgo se borran sus fotos (deleteFinding), así que la captura también.
  finding_id uuid REFERENCES public.safety_findings(id) ON DELETE CASCADE,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
  -- Lo llena el trigger desde profiles: quién tomó la foto, sin confiar en el cliente.
  taken_by_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'usada') = (finding_id IS NOT NULL))
);

CREATE INDEX safety_captures_pendientes_idx ON public.safety_captures (status, taken_at DESC);

CREATE OR REPLACE FUNCTION public.safety_captures_set_autor()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.created_by := auth.uid();
  NEW.taken_by_name := coalesce(
    (SELECT nullif(btrim(p.display_name), '') FROM public.profiles p WHERE p.user_id = auth.uid()),
    ''
  );
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.safety_captures_set_autor() FROM PUBLIC, anon;

CREATE TRIGGER safety_captures_set_autor
  BEFORE INSERT ON public.safety_captures
  FOR EACH ROW EXECUTE FUNCTION public.safety_captures_set_autor();

ALTER TABLE public.safety_captures ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.safety_captures FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.safety_captures TO authenticated;

CREATE POLICY safety_captures_read ON public.safety_captures
  FOR SELECT TO authenticated USING (public.puede_gestionar_seguridad());
CREATE POLICY safety_captures_create ON public.safety_captures
  FOR INSERT TO authenticated WITH CHECK (public.puede_gestionar_seguridad());
CREATE POLICY safety_captures_update ON public.safety_captures
  FOR UPDATE TO authenticated
  USING (public.puede_gestionar_seguridad())
  WITH CHECK (public.puede_gestionar_seguridad());
CREATE POLICY safety_captures_delete ON public.safety_captures
  FOR DELETE TO authenticated USING (public.puede_gestionar_seguridad());
