-- Bloquea reescribir una pregunta ya respondida; solo el Coordinador puede reiniciarla para otro intento.
BEGIN;

CREATE OR REPLACE FUNCTION public.responder_pregunta_iluo(
  p_user_id uuid,
  p_pregunta_id uuid,
  p_opcion integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_es_dev boolean := public.mi_rol() = 'dev';
  v_correcta integer;
  v_total integer;
  v_acierto boolean;
BEGIN
  IF v_actor IS NULL OR NOT public.puede_usar_reclutamiento() THEN
    RAISE EXCEPTION 'Tu cuenta no puede responder esta evaluación' USING ERRCODE = '42501';
  END IF;
  IF NOT v_es_dev AND p_user_id IS DISTINCT FROM v_actor THEN
    RAISE EXCEPTION 'Solo puedes responder preguntas de tu propio perfil' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.iluo_respuestas
    WHERE user_id = p_user_id AND pregunta_id = p_pregunta_id
  ) THEN
    RAISE EXCEPTION 'Esta pregunta ya fue respondida. Solo el Coordinador puede reiniciarla.' USING ERRCODE = '23505';
  END IF;

  SELECT respuesta_correcta, jsonb_array_length(opciones)
  INTO v_correcta, v_total
  FROM public.iluo_preguntas
  WHERE id = p_pregunta_id AND activo;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La pregunta ya no está activa' USING ERRCODE = '22023';
  END IF;
  IF p_opcion IS NULL OR p_opcion < 0 OR p_opcion >= v_total THEN
    RAISE EXCEPTION 'Elige una opción válida' USING ERRCODE = '22023';
  END IF;

  v_acierto := (p_opcion = v_correcta);

  INSERT INTO public.iluo_respuestas (user_id, pregunta_id, opcion_elegida, es_correcta, respondida_en)
  VALUES (p_user_id, p_pregunta_id, p_opcion, v_acierto, now());

  RETURN v_acierto;
END;
$$;

REVOKE ALL ON FUNCTION public.responder_pregunta_iluo(uuid, uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.responder_pregunta_iluo(uuid, uuid, integer) TO authenticated;

COMMIT;
