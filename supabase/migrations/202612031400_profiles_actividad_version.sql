-- ============================================================
-- Actividad y versión de cada cuenta (Ajustes › Usuarios, solo dev).
--
--   visto_en     Última vez que la app estuvo abierta con esta cuenta. Cada sesión lo avisa
--                al abrir la app y cada pocos minutos mientras la pestaña está a la vista.
--   version_app  Marca de la publicación que tiene esa sesión (TIMESTAMP de public/sw.js).
--
-- Cada quien solo escribe lo suyo (registrar_actividad); dev lo lee con la política
-- profiles_select_dev que ya existe. Se puede volver a correr.
-- ============================================================
BEGIN;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS visto_en timestamptz,
  ADD COLUMN IF NOT EXISTS version_app text;

CREATE OR REPLACE FUNCTION public.registrar_actividad(p_version text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.profiles
     SET visto_en = now(),
         version_app = nullif(left(btrim(coalesce(p_version, '')), 40), '')
   WHERE user_id = auth.uid();
$$;

REVOKE ALL ON FUNCTION public.registrar_actividad(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_actividad(text) TO authenticated;

COMMIT;
