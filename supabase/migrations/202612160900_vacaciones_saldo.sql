-- ============================================================
-- Vacaciones: días que se descuentan y saldo de cada quien.
--
-- - Cada cuenta (menos evaluador) se liga a su número de empleado; solo dev lo captura.
-- - Días que trabaja cada turno: parámetro dias_turno (ISO: 1 = lunes … 7 = domingo).
--   Mixto de lunes a sábado; los turnos 1–4 quedan vacíos hasta capturarlos.
-- - Se descuentan solo vacaciones (no permisos): los días que el turno trabaja dentro de las
--   fechas, sin festivos (parámetro festivos). El sábado que sigue a miércoles–jueves–viernes
--   pedidos no se descuenta (si viene en las fechas, tampoco).
-- - Saldo: los días que dev captura a una fecha, más lo que da cada aniversario según la LFT
--   (12 el primer año, +2 hasta 20 al quinto, luego +2 cada 5), menos las vacaciones autorizadas
--   después de capturarlo. Lo no usado se acumula.
-- - Pedir vacaciones exige la cuenta ligada y el turno con días; el cálculo se repite al autorizar.
--
-- Corre después de 202612092500_parametros_reclutamiento.sql. Se puede volver a correr.
-- ============================================================
BEGIN;

-- ─── Cuenta → número de empleado ──────────────────────────────────
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS numero_empleado text;
CREATE UNIQUE INDEX IF NOT EXISTS profiles_numero_empleado_unico
  ON public.profiles (numero_empleado) WHERE numero_empleado IS NOT NULL;

-- Cada usuario edita su perfil; el número de empleado, no.
CREATE OR REPLACE FUNCTION public.profiles_guard_numero_empleado()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.numero_empleado IS DISTINCT FROM OLD.numero_empleado
     AND auth.uid() IS NOT NULL
     AND public.mi_rol() IS DISTINCT FROM 'dev' THEN
    RAISE EXCEPTION 'Solo dev puede vincular una cuenta con su número de empleado'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_guard_numero_empleado_trg ON public.profiles;
CREATE TRIGGER profiles_guard_numero_empleado_trg
  BEFORE UPDATE OF numero_empleado ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.profiles_guard_numero_empleado();

-- ─── Saldo capturado por dev ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.vacaciones_saldos (
  numero_empleado text PRIMARY KEY CHECK (length(btrim(numero_empleado)) > 0),
  -- Días que le quedaban en `al`; desde ahí se suman aniversarios y se restan autorizadas.
  dias            integer NOT NULL,
  al              date NOT NULL,
  capturado_por   uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  capturado_en    timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.vacaciones_saldos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vacaciones_saldos FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.vacaciones_saldos TO authenticated;
DROP POLICY IF EXISTS vacaciones_saldos_select ON public.vacaciones_saldos;
CREATE POLICY vacaciones_saldos_select ON public.vacaciones_saldos FOR SELECT TO authenticated
  USING (public.mi_rol() = 'dev');

-- ─── Días que trabaja cada turno ──────────────────────────────────
INSERT INTO public.parametros_reclutamiento (clave, valor) VALUES
  ('dias_turno', '{ "1": [], "2": [], "3": [], "4": [], "Mixto": [1, 2, 3, 4, 5, 6] }')
ON CONFLICT (clave) DO NOTHING;

-- ─── Lo que se guarda en cada solicitud ───────────────────────────
ALTER TABLE public.ausencias ADD COLUMN IF NOT EXISTS numero_empleado text;
-- Solo vacaciones; null en permisos y en las anteriores a este cambio.
ALTER TABLE public.ausencias ADD COLUMN IF NOT EXISTS dias_descontados integer;

-- ─── Cálculo ──────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.es_festivo(p_dia date)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM parametros_reclutamiento p, jsonb_array_elements(p.valor) r
    WHERE p.clave = 'festivos'
      AND (r ->> 'mes')::int = extract(month FROM p_dia)::int
      AND (
        (r ? 'dia' AND (r ->> 'dia')::int = extract(day FROM p_dia)::int)
        OR (r ? 'dia_semana'
            AND (r ->> 'dia_semana')::int = extract(dow FROM p_dia)::int
            AND (extract(day FROM p_dia)::int - 1) / 7 + 1 = (r ->> 'ocurrencia')::int)
      )
  );
$$;

-- Días de vacaciones que da un año cumplido de antigüedad (LFT, reforma 2023).
CREATE OR REPLACE FUNCTION public.dias_vacaciones_lft(p_anios int)
RETURNS int
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_anios < 1 THEN 0
    WHEN p_anios <= 5 THEN 10 + 2 * p_anios
    ELSE 20 + 2 * ceil((p_anios - 5) / 5.0)::int
  END;
$$;

-- Días a descontar de unas fechas para un empleado. Avisa si su turno no tiene días capturados.
CREATE OR REPLACE FUNCTION public.calcular_vacaciones(p_numero text, p_inicio date, p_fin date)
RETURNS TABLE (descontar int, festivos int, sabado_libre date)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_turno text;
  v_dias jsonb;
  v_dia date;
  v_iso int;
BEGIN
  SELECT e.turno INTO v_turno FROM employees e WHERE e.numero = p_numero LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'El número de empleado % no está en Plantilla. Pide a dev que revise el vínculo.', p_numero USING ERRCODE = '22023';
  END IF;
  SELECT p.valor -> coalesce(v_turno, '') INTO v_dias FROM parametros_reclutamiento p WHERE p.clave = 'dias_turno';
  IF v_dias IS NULL OR jsonb_typeof(v_dias) <> 'array' OR jsonb_array_length(v_dias) = 0 THEN
    RAISE EXCEPTION 'El turno % no tiene días de trabajo capturados. Pide a dev que los capture en Catálogos › Parámetros.',
      coalesce(v_turno, 'sin turno') USING ERRCODE = '22023';
  END IF;

  descontar := 0;
  festivos := 0;
  sabado_libre := NULL;
  v_dia := p_inicio;
  WHILE v_dia <= p_fin LOOP
    v_iso := extract(isodow FROM v_dia)::int;
    IF v_dias @> to_jsonb(v_iso) THEN
      IF public.es_festivo(v_dia) THEN
        festivos := festivos + 1;
      -- Sábado después de miércoles, jueves y viernes pedidos: no se descuenta.
      ELSIF NOT (v_iso = 6 AND v_dia - 3 >= p_inicio) THEN
        descontar := descontar + 1;
      END IF;
    END IF;
    v_dia := v_dia + 1;
  END LOOP;

  -- Si las fechas terminan en viernes con miércoles y jueves, el sábado siguiente queda libre.
  IF extract(isodow FROM p_fin)::int = 5 AND p_fin - 2 >= p_inicio AND v_dias @> to_jsonb(6) THEN
    sabado_libre := p_fin + 1;
  END IF;
  RETURN NEXT;
END;
$$;

-- Saldo de un empleado hoy (null si dev no lo ha capturado) y lo que está por autorizar.
CREATE OR REPLACE FUNCTION public.saldo_vacaciones(p_numero text)
RETURNS TABLE (saldo int, por_autorizar int)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_saldo vacaciones_saldos;
  v_ingreso date;
  v_hoy date := (now() AT TIME ZONE 'America/Mexico_City')::date;
  v_ganados int := 0;
  v_anios int;
BEGIN
  SELECT coalesce(sum(a.dias_descontados), 0)::int INTO por_autorizar
  FROM ausencias a WHERE a.numero_empleado = p_numero AND a.estado = 'pendiente' AND a.tipo = 'vacaciones';

  SELECT * INTO v_saldo FROM vacaciones_saldos s WHERE s.numero_empleado = p_numero;
  IF NOT FOUND THEN
    saldo := NULL;
    RETURN NEXT;
    RETURN;
  END IF;

  SELECT e.fecha_ingreso INTO v_ingreso FROM employees e WHERE e.numero = p_numero LIMIT 1;
  IF v_ingreso IS NOT NULL THEN
    -- Cada aniversario cumplido después de la captura suma lo que marca la LFT.
    v_anios := 1;
    WHILE (v_ingreso + make_interval(years => v_anios))::date <= v_hoy LOOP
      IF (v_ingreso + make_interval(years => v_anios))::date > v_saldo.al THEN
        v_ganados := v_ganados + public.dias_vacaciones_lft(v_anios);
      END IF;
      v_anios := v_anios + 1;
    END LOOP;
  END IF;

  SELECT v_saldo.dias + v_ganados - coalesce(sum(a.dias_descontados), 0)::int INTO saldo
  FROM ausencias a
  WHERE a.numero_empleado = p_numero AND a.estado = 'autorizada' AND a.tipo = 'vacaciones'
    AND a.revisada_en > v_saldo.capturado_en;
  RETURN NEXT;
END;
$$;

-- Número de empleado de una cuenta; avisa si no está ligada.
CREATE OR REPLACE FUNCTION public.numero_empleado_de(p_usuario uuid)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_numero text;
BEGIN
  SELECT nullif(btrim(p.numero_empleado), '') INTO v_numero FROM profiles p WHERE p.user_id = p_usuario;
  IF v_numero IS NULL THEN
    RAISE EXCEPTION 'Tu cuenta no está vinculada a tu número de empleado. Pide a dev que la vincule para solicitar vacaciones.'
      USING ERRCODE = '22023';
  END IF;
  RETURN v_numero;
END;
$$;

-- ─── Para la app ──────────────────────────────────────────────────
-- Vista previa al solicitar vacaciones: días a descontar, festivos, sábado libre y saldo.
CREATE OR REPLACE FUNCTION public.resumen_vacaciones(p_inicio date, p_fin date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_numero text;
  v_calculo record;
  v_saldo record;
BEGIN
  IF auth.uid() IS NULL OR NOT public.puede_usar_reclutamiento() THEN
    RAISE EXCEPTION 'Tu cuenta no puede solicitar ausencias' USING ERRCODE = '42501';
  END IF;
  IF p_inicio IS NULL OR p_fin IS NULL OR p_fin < p_inicio THEN
    RAISE EXCEPTION 'Escribe las fechas de inicio y fin' USING ERRCODE = '22023';
  END IF;
  v_numero := public.numero_empleado_de(auth.uid());
  SELECT * INTO v_calculo FROM public.calcular_vacaciones(v_numero, p_inicio, p_fin);
  SELECT * INTO v_saldo FROM public.saldo_vacaciones(v_numero);
  RETURN jsonb_build_object(
    'descontar', v_calculo.descontar, 'festivos', v_calculo.festivos, 'sabado_libre', v_calculo.sabado_libre,
    'saldo', v_saldo.saldo, 'por_autorizar', v_saldo.por_autorizar);
END;
$$;

-- Saldo de quien solicitó, para su ficha: la propia cuenta o dev.
CREATE OR REPLACE FUNCTION public.saldo_vacaciones_de(p_usuario uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_numero text;
  v_saldo record;
BEGIN
  IF auth.uid() IS NULL OR (p_usuario <> auth.uid() AND public.mi_rol() IS DISTINCT FROM 'dev') THEN
    RAISE EXCEPTION 'No puedes ver el saldo de otra cuenta' USING ERRCODE = '42501';
  END IF;
  SELECT nullif(btrim(p.numero_empleado), '') INTO v_numero FROM profiles p WHERE p.user_id = p_usuario;
  IF v_numero IS NULL THEN RETURN jsonb_build_object('numero_empleado', NULL); END IF;
  SELECT * INTO v_saldo FROM public.saldo_vacaciones(v_numero);
  RETURN jsonb_build_object('numero_empleado', v_numero, 'saldo', v_saldo.saldo, 'por_autorizar', v_saldo.por_autorizar);
END;
$$;

-- Dev liga una cuenta con su número y captura su saldo a hoy. p_numero null quita el vínculo;
-- p_dias null deja el saldo como estaba.
CREATE OR REPLACE FUNCTION public.vincular_empleado(p_usuario uuid, p_numero text, p_dias int)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rol text;
  v_numero text := nullif(btrim(p_numero), '');
BEGIN
  IF auth.uid() IS NULL OR public.mi_rol() IS DISTINCT FROM 'dev' THEN
    RAISE EXCEPTION 'Solo dev puede vincular cuentas con empleados' USING ERRCODE = '42501';
  END IF;
  SELECT role INTO v_rol FROM profiles WHERE user_id = p_usuario;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'La cuenta ya no existe' USING ERRCODE = '22023';
  END IF;
  IF v_rol = 'evaluador' THEN
    RAISE EXCEPTION 'Las cuentas de evaluador no se vinculan con un empleado' USING ERRCODE = '22023';
  END IF;
  IF v_numero IS NOT NULL AND NOT EXISTS (SELECT 1 FROM employees WHERE numero = v_numero) THEN
    RAISE EXCEPTION 'El número % no está en Plantilla', v_numero USING ERRCODE = '22023';
  END IF;
  IF v_numero IS NOT NULL AND EXISTS (SELECT 1 FROM profiles WHERE numero_empleado = v_numero AND user_id <> p_usuario) THEN
    RAISE EXCEPTION 'El número % ya está vinculado a otra cuenta', v_numero USING ERRCODE = '23505';
  END IF;
  IF p_dias IS NOT NULL AND (v_numero IS NULL OR p_dias < 0) THEN
    RAISE EXCEPTION 'El saldo necesita un número de empleado y no puede ser negativo' USING ERRCODE = '22023';
  END IF;

  UPDATE profiles SET numero_empleado = v_numero WHERE user_id = p_usuario;
  IF p_dias IS NOT NULL THEN
    INSERT INTO vacaciones_saldos (numero_empleado, dias, al, capturado_por, capturado_en)
    VALUES (v_numero, p_dias, (now() AT TIME ZONE 'America/Mexico_City')::date, auth.uid(), now())
    ON CONFLICT (numero_empleado) DO UPDATE
      SET dias = EXCLUDED.dias, al = EXCLUDED.al, capturado_por = EXCLUDED.capturado_por, capturado_en = EXCLUDED.capturado_en;
  END IF;
END;
$$;

-- ─── Solicitar: vacaciones exigen vínculo y turno con días ────────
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
  v_numero text;
  v_descontar int;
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

  IF p_tipo = 'vacaciones' THEN
    v_numero := public.numero_empleado_de(v_actor);
    SELECT c.descontar INTO v_descontar FROM public.calcular_vacaciones(v_numero, p_inicio, p_fin) c;
  END IF;

  SELECT coalesce(nullif(btrim(p.display_name), ''), u.email) INTO v_nombre
  FROM auth.users u LEFT JOIN profiles p ON p.user_id = u.id
  WHERE u.id = v_actor;

  INSERT INTO ausencias (id, solicitante_id, solicitante_nombre, tipo, inicio, fin, requiere_excepcion, bloquea_fechas,
    numero_empleado, dias_descontados)
  VALUES (p_id, v_actor, coalesce(v_nombre, 'Sin nombre'), p_tipo, p_inicio, p_fin,
    p_tipo = 'vacaciones' AND p_inicio < v_hoy + (SELECT (valor #>> '{}')::int FROM parametros_reclutamiento WHERE clave = 'dias_anticipacion'),
    v_rol = 'analista', v_numero, v_descontar);
  RETURN p_id;
END;
$$;

-- ─── Autorizar: los días se recalculan con el turno y festivos de hoy ─
CREATE OR REPLACE FUNCTION public.revisar_ausencia(p_id uuid, p_estado text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ausencia ausencias;
  v_descontar int;
BEGIN
  IF auth.uid() IS NULL OR public.mi_rol() IS DISTINCT FROM 'dev' THEN
    RAISE EXCEPTION 'Solo dev puede autorizar o rechazar ausencias' USING ERRCODE = '42501';
  END IF;
  IF p_estado NOT IN ('autorizada', 'rechazada') THEN
    RAISE EXCEPTION 'Estado no válido' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_ausencia FROM ausencias WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'La solicitud ya no está disponible' USING ERRCODE = '22023';
  END IF;
  IF v_ausencia.estado = p_estado THEN RETURN p_id; END IF;
  IF v_ausencia.estado <> 'pendiente' THEN
    RAISE EXCEPTION 'Solo se revisan solicitudes pendientes' USING ERRCODE = '22023';
  END IF;
  v_descontar := v_ausencia.dias_descontados;
  IF p_estado = 'autorizada' AND v_ausencia.numero_empleado IS NOT NULL THEN
    SELECT c.descontar INTO v_descontar FROM public.calcular_vacaciones(v_ausencia.numero_empleado, v_ausencia.inicio, v_ausencia.fin) c;
  END IF;
  UPDATE ausencias SET estado = p_estado, revisada_en = now(), revisada_por = auth.uid(), dias_descontados = v_descontar
  WHERE id = p_id;
  RETURN p_id;
END;
$$;

REVOKE ALL ON FUNCTION public.es_festivo(date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.calcular_vacaciones(text, date, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.saldo_vacaciones(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.numero_empleado_de(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.resumen_vacaciones(date, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.saldo_vacaciones_de(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.vincular_empleado(uuid, text, int) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.solicitar_ausencia(uuid, text, date, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.revisar_ausencia(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.es_festivo(date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.resumen_vacaciones(date, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.saldo_vacaciones_de(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.vincular_empleado(uuid, text, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.solicitar_ausencia(uuid, text, date, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revisar_ausencia(uuid, text) TO authenticated;

COMMIT;
