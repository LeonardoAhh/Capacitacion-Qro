-- ============================================================
-- Parámetros de Reclutamiento: metas, umbrales y listas que antes estaban escritos en el código.
-- Una fila por parámetro (clave → valor jsonb). Leer: Reclutamiento. Escribir: solo dev (por SQL
-- mientras no haya pantalla). La app y solicitar_ausencia() leen de aquí.
--
--   meta_ausentismo        % de ausentismo del mes: arriba es alerta, arriba del doble crítico.
--   area_alerta/critica    % de incidencias de un área en un día (detalle por día del reporte).
--   retencion_favorable    % de retención desde el que el reclutador está en "Favorable".
--   dias_anticipacion      Días naturales para pedir vacaciones sin excepción.
--   politica_ausencias     Textos que se leen al solicitar; {dias} = dias_anticipacion.
--   meta_pauta(_reclutador) Contrataciones de Pauta por semana: equipo y por reclutador.
--   fuente_pauta           Fuente de candidatos que cuenta como Pauta.
--   fuentes                Fuentes de candidatos para elegir en la captura.
--   festivos               Reglas de días festivos: { label, mes (1-12), dia } o
--                          { label, mes, dia_semana (0 = domingo), ocurrencia }.
-- Se puede volver a correr: no pisa valores ya cambiados.
-- ============================================================
BEGIN;

CREATE TABLE IF NOT EXISTS public.parametros_reclutamiento (
  clave text PRIMARY KEY,
  valor jsonb NOT NULL
);

ALTER TABLE public.parametros_reclutamiento ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.parametros_reclutamiento FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.parametros_reclutamiento TO authenticated;
DROP POLICY IF EXISTS parametros_reclutamiento_select ON public.parametros_reclutamiento;
CREATE POLICY parametros_reclutamiento_select ON public.parametros_reclutamiento
  FOR SELECT TO authenticated USING (public.puede_usar_reclutamiento());
DROP POLICY IF EXISTS parametros_reclutamiento_escribir ON public.parametros_reclutamiento;
CREATE POLICY parametros_reclutamiento_escribir ON public.parametros_reclutamiento
  FOR ALL TO authenticated USING (public.mi_rol() = 'dev') WITH CHECK (public.mi_rol() = 'dev');

INSERT INTO public.parametros_reclutamiento (clave, valor) VALUES
  ('meta_ausentismo', '2.5'),
  ('area_alerta', '5'),
  ('area_critica', '15'),
  ('retencion_favorable', '70'),
  ('dias_anticipacion', '14'),
  ('politica_ausencias', '[
    "Solicita vacaciones con al menos {dias} días naturales de anticipación.",
    "El primer periodo vacacional debe ser de al menos 6 días continuos.",
    "No se permiten fechas pasadas ni canjear faltas por vacaciones.",
    "Con menos anticipación necesitas autorización del jefe de área, buen desempeño y ninguna falta injustificada en los últimos 30 días.",
    "Antes de ausentarte, deja tus pendientes y el estatus de procesos, vacantes y entrevistas."
  ]'),
  ('meta_pauta', '14'),
  ('meta_pauta_reclutador', '7'),
  ('fuente_pauta', '"Pauta"'),
  ('fuentes', '["LinkedIn", "Indeed", "OCC", "Computrabajo", "Referido", "Facebook", "Pauta", "Volanteo", "Lona"]'),
  ('festivos', '[
    { "label": "Año Nuevo", "mes": 1, "dia": 1 },
    { "label": "Día de la Constitución", "mes": 2, "dia_semana": 1, "ocurrencia": 1 },
    { "label": "Natalicio de Benito Juárez", "mes": 3, "dia_semana": 1, "ocurrencia": 3 },
    { "label": "Día del Trabajo", "mes": 5, "dia": 1 },
    { "label": "Día de las Madres", "mes": 5, "dia": 10 },
    { "label": "Independencia", "mes": 9, "dia": 16 },
    { "label": "Revolución", "mes": 11, "dia_semana": 1, "ocurrencia": 3 },
    { "label": "Navidad", "mes": 12, "dia": 25 }
  ]')
ON CONFLICT (clave) DO NOTHING;

-- Los días de anticipación salen de la tabla (antes, 14 fijo).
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
    p_tipo = 'vacaciones' AND p_inicio < v_hoy + (SELECT (valor #>> '{}')::int FROM parametros_reclutamiento WHERE clave = 'dias_anticipacion'), v_rol = 'analista');
  RETURN p_id;
END;
$$;

COMMIT;
