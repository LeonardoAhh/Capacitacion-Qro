-- ============================================================
-- Ausencias (Reclutamiento), traídas de rys: solicitudes de vacaciones y permisos.
--
-- Solicitan dev, admin y analista; solo dev autoriza o rechaza (también las suyas).
-- Cada quien ve las suyas y dev ve todas. Las fechas de dos analistas no se pueden cruzar
-- (pendientes o autorizadas). Vacaciones con menos de 14 días de anticipación se marcan como
-- excepción: no se bloquean, las ve quien autoriza.
--
-- Todo se escribe con funciones: el servidor pone quién pide y su nombre.
-- Corre después de 202612091200_reportes_diarios.sql. Se puede volver a correr.
-- ============================================================
BEGIN;

-- Rol real de la cuenta. get_my_role() devuelve 'dev' también para admin y analista
-- (202611251000_admin_igual_que_dev.sql); lo que es solo de dev usa esta.
CREATE OR REPLACE FUNCTION public.mi_rol()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE user_id = auth.uid();
$$;
REVOKE ALL ON FUNCTION public.mi_rol() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mi_rol() TO authenticated;

CREATE TABLE IF NOT EXISTS public.ausencias (
  id                 uuid PRIMARY KEY,
  solicitante_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  solicitante_nombre text NOT NULL CHECK (length(btrim(solicitante_nombre)) > 0),
  tipo               text NOT NULL CHECK (tipo IN ('vacaciones', 'permiso')),
  inicio             date NOT NULL,
  fin                date NOT NULL CHECK (fin >= inicio),
  solicitada_en      timestamptz NOT NULL DEFAULT now(),
  requiere_excepcion boolean NOT NULL,
  -- Solicitudes de analistas: sus fechas no se cruzan con las de otro analista.
  bloquea_fechas     boolean NOT NULL,
  estado             text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'autorizada', 'rechazada')),
  revisada_en        timestamptz,
  revisada_por       uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE public.ausencias DROP CONSTRAINT IF EXISTS ausencias_fechas_analistas;
ALTER TABLE public.ausencias ADD CONSTRAINT ausencias_fechas_analistas
  EXCLUDE USING gist (daterange(inicio, fin, '[]') WITH &&)
  WHERE (bloquea_fechas AND estado IN ('pendiente', 'autorizada'));

CREATE INDEX IF NOT EXISTS ausencias_solicitada_idx ON public.ausencias (solicitada_en DESC, id DESC);
CREATE INDEX IF NOT EXISTS ausencias_solicitante_idx ON public.ausencias (solicitante_id);

ALTER TABLE public.ausencias ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ausencias FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.ausencias TO authenticated;

DROP POLICY IF EXISTS ausencias_select ON public.ausencias;
CREATE POLICY ausencias_select ON public.ausencias FOR SELECT TO authenticated
  USING (public.puede_usar_reclutamiento() AND (solicitante_id = auth.uid() OR public.mi_rol() = 'dev'));

-- ─── Solicitar ────────────────────────────────────────────────────
-- El id lo genera el cliente: reintentar el mismo guardado no duplica la solicitud.
CREATE OR REPLACE FUNCTION public.solicitar_ausencia(p_id uuid, p_tipo text, p_inicio date, p_fin date)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_rol text := public.mi_rol();
  v_hoy date := (now() AT TIME ZONE 'America/Mexico_City')::date;
  v_nombre text;
  v_guardada ausencias;
BEGIN
  IF v_actor IS NULL OR NOT public.puede_usar_reclutamiento() THEN
    RAISE EXCEPTION 'Tu cuenta no puede solicitar ausencias' USING ERRCODE = '42501';
  END IF;
  IF p_id IS NULL OR p_tipo IS NULL OR p_tipo NOT IN ('vacaciones', 'permiso') OR p_inicio IS NULL OR p_fin IS NULL THEN
    RAISE EXCEPTION 'Elige el tipo y las fechas de la solicitud' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_guardada FROM ausencias WHERE id = p_id;
  IF FOUND THEN
    IF v_guardada.solicitante_id <> v_actor OR v_guardada.tipo <> p_tipo OR v_guardada.inicio <> p_inicio OR v_guardada.fin <> p_fin THEN
      RAISE EXCEPTION 'La solicitud ya existe con otros datos' USING ERRCODE = '23505';
    END IF;
    RETURN p_id;
  END IF;

  IF p_inicio < v_hoy THEN
    RAISE EXCEPTION 'La fecha de inicio no puede ser anterior a hoy' USING ERRCODE = '22023';
  END IF;
  IF p_fin < p_inicio THEN
    RAISE EXCEPTION 'La fecha final debe ser igual o posterior a la inicial' USING ERRCODE = '22023';
  END IF;

  SELECT coalesce(nullif(btrim(p.display_name), ''), u.email) INTO v_nombre
  FROM auth.users u LEFT JOIN profiles p ON p.user_id = u.id
  WHERE u.id = v_actor;

  INSERT INTO ausencias (id, solicitante_id, solicitante_nombre, tipo, inicio, fin, requiere_excepcion, bloquea_fechas)
  VALUES (p_id, v_actor, coalesce(v_nombre, 'Sin nombre'), p_tipo, p_inicio, p_fin,
    p_tipo = 'vacaciones' AND p_inicio < v_hoy + 14, v_rol = 'analista');
  RETURN p_id;
END;
$$;

-- ─── Autorizar o rechazar (solo dev) ──────────────────────────────
CREATE OR REPLACE FUNCTION public.revisar_ausencia(p_id uuid, p_estado text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actual text;
BEGIN
  IF auth.uid() IS NULL OR public.mi_rol() IS DISTINCT FROM 'dev' THEN
    RAISE EXCEPTION 'Solo dev puede autorizar o rechazar ausencias' USING ERRCODE = '42501';
  END IF;
  IF p_estado NOT IN ('autorizada', 'rechazada') THEN
    RAISE EXCEPTION 'Estado no válido' USING ERRCODE = '22023';
  END IF;
  SELECT estado INTO v_actual FROM ausencias WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'La solicitud ya no está disponible' USING ERRCODE = '22023';
  END IF;
  IF v_actual = p_estado THEN RETURN p_id; END IF;
  IF v_actual <> 'pendiente' THEN
    RAISE EXCEPTION 'Solo se revisan solicitudes pendientes' USING ERRCODE = '22023';
  END IF;
  UPDATE ausencias SET estado = p_estado, revisada_en = now(), revisada_por = auth.uid() WHERE id = p_id;
  RETURN p_id;
END;
$$;

-- ─── Eliminar (pendientes: las propias, o cualquiera si es dev) ───
CREATE OR REPLACE FUNCTION public.eliminar_ausencia(p_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ausencia ausencias;
BEGIN
  IF auth.uid() IS NULL OR NOT public.puede_usar_reclutamiento() THEN
    RAISE EXCEPTION 'Tu cuenta no puede eliminar ausencias' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_ausencia FROM ausencias WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN p_id; END IF;
  IF v_ausencia.solicitante_id <> auth.uid() AND public.mi_rol() IS DISTINCT FROM 'dev' THEN
    RAISE EXCEPTION 'Solo puedes eliminar tus solicitudes' USING ERRCODE = '42501';
  END IF;
  IF v_ausencia.estado <> 'pendiente' THEN
    RAISE EXCEPTION 'Solo se eliminan solicitudes pendientes' USING ERRCODE = '22023';
  END IF;
  DELETE FROM ausencias WHERE id = p_id;
  RETURN p_id;
END;
$$;

REVOKE ALL ON FUNCTION public.solicitar_ausencia(uuid, text, date, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.revisar_ausencia(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.eliminar_ausencia(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.solicitar_ausencia(uuid, text, date, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revisar_ausencia(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.eliminar_ausencia(uuid) TO authenticated;

COMMIT;
