-- Perfil y onboarding ILUO de Reclutamiento (idempotente; requiere 202612091800_indicadores_reclutamiento.sql).
BEGIN;

CREATE TABLE IF NOT EXISTS public.reclutador_perfiles (
  reclutador_id  uuid PRIMARY KEY REFERENCES public.reclutadores(id) ON DELETE CASCADE,
  user_id        uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  puesto         text NOT NULL DEFAULT 'analista_b' CHECK (puesto IN ('analista_a', 'analista_b')),
  fecha_ingreso  date,
  notas          text,
  actualizado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.iluo_procesos (
  id                            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clave                         text UNIQUE,
  bloque                        text NOT NULL CHECK (bloque IN ('normatividad', 'atraccion', 'seleccion', 'contratacion', 'seguimiento')),
  orden                         integer NOT NULL DEFAULT 0,
  nombre                        text NOT NULL CHECK (length(btrim(nombre)) > 0),
  descripcion                   text,
  alcance                       text NOT NULL DEFAULT 'ambos' CHECK (alcance IN ('ambos', 'analista_a', 'analista_b')),
  meta_30                       text NOT NULL DEFAULT 'L' CHECK (meta_30 IN ('I', 'L', 'U', 'O')),
  meta_60                       text NOT NULL DEFAULT 'U' CHECK (meta_60 IN ('I', 'L', 'U', 'O')),
  meta_90                       text NOT NULL DEFAULT 'U' CHECK (meta_90 IN ('I', 'L', 'U', 'O')),
  requiere_autorizacion_siempre boolean NOT NULL DEFAULT false,
  activo                        boolean NOT NULL DEFAULT true,
  actualizado_en                timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS iluo_procesos_bloque_orden_idx ON public.iluo_procesos (bloque, orden, nombre);

CREATE TABLE IF NOT EXISTS public.iluo_lineas_rojas (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clave          text UNIQUE,
  orden          integer NOT NULL DEFAULT 0,
  titulo         text NOT NULL CHECK (length(btrim(titulo)) > 0),
  detalle        text NOT NULL CHECK (length(btrim(detalle)) > 0),
  activo         boolean NOT NULL DEFAULT true,
  actualizado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS iluo_lineas_rojas_orden_idx ON public.iluo_lineas_rojas (orden, titulo);

CREATE TABLE IF NOT EXISTS public.iluo_pruebas (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clave                  text UNIQUE,
  orden                  integer NOT NULL DEFAULT 0,
  nombre                 text NOT NULL CHECK (length(btrim(nombre)) > 0),
  codigo                 text NOT NULL CHECK (length(btrim(codigo)) > 0),
  enfoque                text NOT NULL CHECK (length(btrim(enfoque)) > 0),
  aplica_operativos      boolean NOT NULL DEFAULT false,
  aplica_administrativos boolean NOT NULL DEFAULT true,
  activo                 boolean NOT NULL DEFAULT true,
  actualizado_en         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS iluo_pruebas_orden_idx ON public.iluo_pruebas (orden, nombre);

CREATE TABLE IF NOT EXISTS public.iluo_reglas_operativas (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clave          text UNIQUE,
  orden          integer NOT NULL DEFAULT 0,
  titulo         text NOT NULL CHECK (length(btrim(titulo)) > 0),
  valor          text NOT NULL CHECK (length(btrim(valor)) > 0),
  activo         boolean NOT NULL DEFAULT true,
  actualizado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS iluo_reglas_operativas_orden_idx ON public.iluo_reglas_operativas (orden, titulo);

CREATE TABLE IF NOT EXISTS public.iluo_evaluaciones (
  reclutador_id      uuid NOT NULL REFERENCES public.reclutadores(id) ON DELETE CASCADE,
  proceso_id         uuid NOT NULL REFERENCES public.iluo_procesos(id) ON DELETE CASCADE,
  nivel              text CHECK (nivel IS NULL OR nivel IN ('I', 'L', 'U', 'O')),
  comentario         text,
  evaluado_en        timestamptz,
  evaluado_por       uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  solicitud_revision boolean NOT NULL DEFAULT false,
  solicitud_nota     text,
  solicitud_en       timestamptz,
  PRIMARY KEY (reclutador_id, proceso_id)
);
CREATE INDEX IF NOT EXISTS iluo_evaluaciones_solicitud_idx ON public.iluo_evaluaciones (reclutador_id) WHERE solicitud_revision;

CREATE TABLE IF NOT EXISTS public.iluo_cortes (
  reclutador_id     uuid NOT NULL REFERENCES public.reclutadores(id) ON DELETE CASCADE,
  etapa             integer NOT NULL CHECK (etapa IN (30, 60, 90)),
  completado        boolean NOT NULL DEFAULT false,
  fecha_revision    date,
  porcentaje_avance integer CHECK (porcentaje_avance IS NULL OR porcentaje_avance BETWEEN 0 AND 100),
  acuerdos          text,
  revisado_por      uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actualizado_en    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (reclutador_id, etapa)
);

CREATE TABLE IF NOT EXISTS public.iluo_preguntas (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clave              text UNIQUE,
  bloque             text NOT NULL CHECK (bloque IN ('normatividad', 'atraccion', 'seleccion', 'contratacion', 'seguimiento')),
  etapa              integer NOT NULL DEFAULT 30 CHECK (etapa IN (30, 60, 90)),
  orden              integer NOT NULL DEFAULT 0,
  pregunta           text NOT NULL CHECK (length(btrim(pregunta)) > 0),
  opciones           jsonb NOT NULL CHECK (jsonb_typeof(opciones) = 'array' AND jsonb_array_length(opciones) BETWEEN 2 AND 4),
  respuesta_correcta integer NOT NULL CHECK (respuesta_correcta >= 0 AND respuesta_correcta < jsonb_array_length(opciones)),
  explicacion        text,
  activo             boolean NOT NULL DEFAULT true,
  actualizado_en     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS iluo_preguntas_etapa_orden_idx ON public.iluo_preguntas (etapa, orden, pregunta);

CREATE TABLE IF NOT EXISTS public.iluo_respuestas (
  reclutador_id  uuid NOT NULL REFERENCES public.reclutadores(id) ON DELETE CASCADE,
  pregunta_id    uuid NOT NULL REFERENCES public.iluo_preguntas(id) ON DELETE CASCADE,
  opcion_elegida integer NOT NULL CHECK (opcion_elegida >= 0),
  es_correcta    boolean NOT NULL,
  respondida_en  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (reclutador_id, pregunta_id)
);

-- Timestamps automáticos en actualizaciones.
CREATE OR REPLACE FUNCTION public.iluo_touch_actualizado_en()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.actualizado_en := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS reclutador_perfiles_touch_trg ON public.reclutador_perfiles;
CREATE TRIGGER reclutador_perfiles_touch_trg
  BEFORE UPDATE ON public.reclutador_perfiles
  FOR EACH ROW EXECUTE FUNCTION public.iluo_touch_actualizado_en();

DROP TRIGGER IF EXISTS iluo_procesos_touch_trg ON public.iluo_procesos;
CREATE TRIGGER iluo_procesos_touch_trg
  BEFORE UPDATE ON public.iluo_procesos
  FOR EACH ROW EXECUTE FUNCTION public.iluo_touch_actualizado_en();

DROP TRIGGER IF EXISTS iluo_lineas_rojas_touch_trg ON public.iluo_lineas_rojas;
CREATE TRIGGER iluo_lineas_rojas_touch_trg
  BEFORE UPDATE ON public.iluo_lineas_rojas
  FOR EACH ROW EXECUTE FUNCTION public.iluo_touch_actualizado_en();

DROP TRIGGER IF EXISTS iluo_pruebas_touch_trg ON public.iluo_pruebas;
CREATE TRIGGER iluo_pruebas_touch_trg
  BEFORE UPDATE ON public.iluo_pruebas
  FOR EACH ROW EXECUTE FUNCTION public.iluo_touch_actualizado_en();

DROP TRIGGER IF EXISTS iluo_reglas_operativas_touch_trg ON public.iluo_reglas_operativas;
CREATE TRIGGER iluo_reglas_operativas_touch_trg
  BEFORE UPDATE ON public.iluo_reglas_operativas
  FOR EACH ROW EXECUTE FUNCTION public.iluo_touch_actualizado_en();

DROP TRIGGER IF EXISTS iluo_cortes_touch_trg ON public.iluo_cortes;
CREATE TRIGGER iluo_cortes_touch_trg
  BEFORE UPDATE ON public.iluo_cortes
  FOR EACH ROW EXECUTE FUNCTION public.iluo_touch_actualizado_en();

DROP TRIGGER IF EXISTS iluo_preguntas_touch_trg ON public.iluo_preguntas;
CREATE TRIGGER iluo_preguntas_touch_trg
  BEFORE UPDATE ON public.iluo_preguntas
  FOR EACH ROW EXECUTE FUNCTION public.iluo_touch_actualizado_en();

-- RLS: Reclutamiento lee catálogos; cada analista lee solo su perfil; solo dev escribe directo.
ALTER TABLE public.reclutador_perfiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.iluo_procesos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.iluo_lineas_rojas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.iluo_pruebas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.iluo_reglas_operativas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.iluo_evaluaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.iluo_cortes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.iluo_preguntas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.iluo_respuestas ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON
  public.reclutador_perfiles,
  public.iluo_procesos,
  public.iluo_lineas_rojas,
  public.iluo_pruebas,
  public.iluo_reglas_operativas,
  public.iluo_evaluaciones,
  public.iluo_cortes,
  public.iluo_preguntas,
  public.iluo_respuestas
FROM PUBLIC, anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.reclutador_perfiles,
  public.iluo_procesos,
  public.iluo_lineas_rojas,
  public.iluo_pruebas,
  public.iluo_reglas_operativas,
  public.iluo_evaluaciones,
  public.iluo_cortes,
  public.iluo_preguntas,
  public.iluo_respuestas
TO authenticated;

DROP POLICY IF EXISTS reclutador_perfiles_select ON public.reclutador_perfiles;
CREATE POLICY reclutador_perfiles_select ON public.reclutador_perfiles FOR SELECT TO authenticated
  USING (public.puede_usar_reclutamiento() AND (public.mi_rol() = 'dev' OR user_id = auth.uid()));
DROP POLICY IF EXISTS reclutador_perfiles_dev ON public.reclutador_perfiles;
CREATE POLICY reclutador_perfiles_dev ON public.reclutador_perfiles FOR ALL TO authenticated
  USING (public.mi_rol() = 'dev') WITH CHECK (public.mi_rol() = 'dev');

DROP POLICY IF EXISTS iluo_procesos_select ON public.iluo_procesos;
CREATE POLICY iluo_procesos_select ON public.iluo_procesos FOR SELECT TO authenticated
  USING (public.puede_usar_reclutamiento());
DROP POLICY IF EXISTS iluo_procesos_dev ON public.iluo_procesos;
CREATE POLICY iluo_procesos_dev ON public.iluo_procesos FOR ALL TO authenticated
  USING (public.mi_rol() = 'dev') WITH CHECK (public.mi_rol() = 'dev');

DROP POLICY IF EXISTS iluo_lineas_rojas_select ON public.iluo_lineas_rojas;
CREATE POLICY iluo_lineas_rojas_select ON public.iluo_lineas_rojas FOR SELECT TO authenticated
  USING (public.puede_usar_reclutamiento());
DROP POLICY IF EXISTS iluo_lineas_rojas_dev ON public.iluo_lineas_rojas;
CREATE POLICY iluo_lineas_rojas_dev ON public.iluo_lineas_rojas FOR ALL TO authenticated
  USING (public.mi_rol() = 'dev') WITH CHECK (public.mi_rol() = 'dev');

DROP POLICY IF EXISTS iluo_pruebas_select ON public.iluo_pruebas;
CREATE POLICY iluo_pruebas_select ON public.iluo_pruebas FOR SELECT TO authenticated
  USING (public.puede_usar_reclutamiento());
DROP POLICY IF EXISTS iluo_pruebas_dev ON public.iluo_pruebas;
CREATE POLICY iluo_pruebas_dev ON public.iluo_pruebas FOR ALL TO authenticated
  USING (public.mi_rol() = 'dev') WITH CHECK (public.mi_rol() = 'dev');

DROP POLICY IF EXISTS iluo_reglas_operativas_select ON public.iluo_reglas_operativas;
CREATE POLICY iluo_reglas_operativas_select ON public.iluo_reglas_operativas FOR SELECT TO authenticated
  USING (public.puede_usar_reclutamiento());
DROP POLICY IF EXISTS iluo_reglas_operativas_dev ON public.iluo_reglas_operativas;
CREATE POLICY iluo_reglas_operativas_dev ON public.iluo_reglas_operativas FOR ALL TO authenticated
  USING (public.mi_rol() = 'dev') WITH CHECK (public.mi_rol() = 'dev');

DROP POLICY IF EXISTS iluo_evaluaciones_select ON public.iluo_evaluaciones;
CREATE POLICY iluo_evaluaciones_select ON public.iluo_evaluaciones FOR SELECT TO authenticated
  USING (
    public.puede_usar_reclutamiento() AND (
      public.mi_rol() = 'dev'
      OR EXISTS (
        SELECT 1 FROM public.reclutador_perfiles rp
        WHERE rp.reclutador_id = iluo_evaluaciones.reclutador_id AND rp.user_id = auth.uid()
      )
    )
  );
DROP POLICY IF EXISTS iluo_evaluaciones_dev ON public.iluo_evaluaciones;
CREATE POLICY iluo_evaluaciones_dev ON public.iluo_evaluaciones FOR ALL TO authenticated
  USING (public.mi_rol() = 'dev') WITH CHECK (public.mi_rol() = 'dev');

DROP POLICY IF EXISTS iluo_cortes_select ON public.iluo_cortes;
CREATE POLICY iluo_cortes_select ON public.iluo_cortes FOR SELECT TO authenticated
  USING (
    public.puede_usar_reclutamiento() AND (
      public.mi_rol() = 'dev'
      OR EXISTS (
        SELECT 1 FROM public.reclutador_perfiles rp
        WHERE rp.reclutador_id = iluo_cortes.reclutador_id AND rp.user_id = auth.uid()
      )
    )
  );
DROP POLICY IF EXISTS iluo_cortes_dev ON public.iluo_cortes;
CREATE POLICY iluo_cortes_dev ON public.iluo_cortes FOR ALL TO authenticated
  USING (public.mi_rol() = 'dev') WITH CHECK (public.mi_rol() = 'dev');

DROP POLICY IF EXISTS iluo_preguntas_select ON public.iluo_preguntas;
CREATE POLICY iluo_preguntas_select ON public.iluo_preguntas FOR SELECT TO authenticated
  USING (public.puede_usar_reclutamiento());
DROP POLICY IF EXISTS iluo_preguntas_dev ON public.iluo_preguntas;
CREATE POLICY iluo_preguntas_dev ON public.iluo_preguntas FOR ALL TO authenticated
  USING (public.mi_rol() = 'dev') WITH CHECK (public.mi_rol() = 'dev');

DROP POLICY IF EXISTS iluo_respuestas_select ON public.iluo_respuestas;
CREATE POLICY iluo_respuestas_select ON public.iluo_respuestas FOR SELECT TO authenticated
  USING (
    public.puede_usar_reclutamiento() AND (
      public.mi_rol() = 'dev'
      OR EXISTS (
        SELECT 1 FROM public.reclutador_perfiles rp
        WHERE rp.reclutador_id = iluo_respuestas.reclutador_id AND rp.user_id = auth.uid()
      )
    )
  );
DROP POLICY IF EXISTS iluo_respuestas_dev ON public.iluo_respuestas;
CREATE POLICY iluo_respuestas_dev ON public.iluo_respuestas FOR ALL TO authenticated
  USING (public.mi_rol() = 'dev') WITH CHECK (public.mi_rol() = 'dev');

-- RPC: el analista solo puede pedir o retirar revisión, nunca modificar su nivel ILUO.
CREATE OR REPLACE FUNCTION public.solicitar_revision_iluo(
  p_reclutador_id uuid,
  p_proceso_id uuid,
  p_activar boolean,
  p_nota text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_es_dev boolean := public.mi_rol() = 'dev';
  v_es_dueno boolean;
  v_nota text := nullif(btrim(coalesce(p_nota, '')), '');
BEGIN
  IF v_actor IS NULL OR NOT public.puede_usar_reclutamiento() THEN
    RAISE EXCEPTION 'Tu cuenta no puede solicitar revisiones' USING ERRCODE = '42501';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.reclutador_perfiles
    WHERE reclutador_id = p_reclutador_id AND user_id = v_actor
  ) INTO v_es_dueno;

  IF NOT v_es_dev AND NOT v_es_dueno THEN
    RAISE EXCEPTION 'Solo puedes solicitar revisión sobre tu propio perfil' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.iluo_procesos WHERE id = p_proceso_id AND activo) THEN
    RAISE EXCEPTION 'El proceso ya no está activo' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.iluo_evaluaciones (reclutador_id, proceso_id, solicitud_revision, solicitud_nota, solicitud_en)
  VALUES (
    p_reclutador_id,
    p_proceso_id,
    p_activar,
    CASE WHEN p_activar THEN v_nota ELSE NULL END,
    CASE WHEN p_activar THEN now() ELSE NULL END
  )
  ON CONFLICT (reclutador_id, proceso_id) DO UPDATE SET
    solicitud_revision = p_activar,
    solicitud_nota = CASE WHEN p_activar THEN v_nota ELSE NULL END,
    solicitud_en = CASE WHEN p_activar THEN now() ELSE NULL END;
END;
$$;

REVOKE ALL ON FUNCTION public.solicitar_revision_iluo(uuid, uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.solicitar_revision_iluo(uuid, uuid, boolean, text) TO authenticated;

-- RPC: califica la respuesta del examen en servidor para evitar manipulación desde el cliente.
CREATE OR REPLACE FUNCTION public.responder_pregunta_iluo(
  p_reclutador_id uuid,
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
  v_es_dueno boolean;
  v_correcta integer;
  v_total integer;
  v_acierto boolean;
BEGIN
  IF v_actor IS NULL OR NOT public.puede_usar_reclutamiento() THEN
    RAISE EXCEPTION 'Tu cuenta no puede responder esta evaluación' USING ERRCODE = '42501';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.reclutador_perfiles
    WHERE reclutador_id = p_reclutador_id AND user_id = v_actor
  ) INTO v_es_dueno;

  IF NOT v_es_dev AND NOT v_es_dueno THEN
    RAISE EXCEPTION 'Solo puedes responder preguntas de tu propio perfil' USING ERRCODE = '42501';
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

  INSERT INTO public.iluo_respuestas (reclutador_id, pregunta_id, opcion_elegida, es_correcta, respondida_en)
  VALUES (p_reclutador_id, p_pregunta_id, p_opcion, v_acierto, now())
  ON CONFLICT (reclutador_id, pregunta_id) DO UPDATE SET
    opcion_elegida = EXCLUDED.opcion_elegida,
    es_correcta = EXCLUDED.es_correcta,
    respondida_en = EXCLUDED.respondida_en;

  RETURN v_acierto;
END;
$$;

REVOKE ALL ON FUNCTION public.responder_pregunta_iluo(uuid, uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.responder_pregunta_iluo(uuid, uuid, integer) TO authenticated;

-- RPC: cuentas vinculables a una ficha de reclutador (solo dev).
CREATE OR REPLACE FUNCTION public.listar_cuentas_reclutamiento()
RETURNS TABLE (user_id uuid, display_name text, email text, role text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.mi_rol() IS DISTINCT FROM 'dev' THEN
    RAISE EXCEPTION 'Solo el coordinador puede consultar cuentas' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT p.user_id, p.display_name, p.email, p.role
  FROM public.profiles p
  WHERE p.role IN ('analista', 'dev', 'admin')
  ORDER BY coalesce(nullif(btrim(p.display_name), ''), p.email);
END;
$$;

REVOKE ALL ON FUNCTION public.listar_cuentas_reclutamiento() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.listar_cuentas_reclutamiento() TO authenticated;

-- Catálogo inicial de procesos ILUO (editables desde la app; alineado a descriptivos e IT-ADM-003 Rev. 6).
INSERT INTO public.iluo_procesos (clave, bloque, orden, nombre, descripcion, alcance, meta_30, meta_60, meta_90, requiere_autorizacion_siempre) VALUES
  ('norm_procedimientos', 'normatividad', 10, 'Procedimientos e instrucciones obligatorias', 'Conoce y aplica IT-ADM-003 Rev. 6 (Solicitud y suministro), PRO-ASC-018, IT-ADM-002 (Programa motivacional) e IT-REC-003 (Baja de personal).', 'ambos', 'U', 'U', 'U', false),
  ('norm_seguridad_5s', 'normatividad', 20, '5''s, EPP y Seguridad e Higiene en planta', 'Mantiene orden y limpieza en oficina/archivo, porta EPP al ingresar a planta y reporta actos o condiciones inseguras.', 'ambos', 'U', 'U', 'U', false),
  ('norm_ritmo_sla', 'normatividad', 30, 'Ritmo operativo, cortes y tiempos compromiso', 'Opera con meta de 12 días de cobertura, envío de altas a Nóminas CDMX Martes y Jueves a más tardar 14:00 h, e ingresos Miércoles y Viernes.', 'ambos', 'U', 'U', 'U', false),
  ('norm_prevencion_inclusion', 'normatividad', 35, 'Prevención de trabajo forzado/infantil e inclusión (NOM-034)', 'Valida mayoría de edad (18+) con ID vigente, contratación voluntaria sin cobros ni retención de documentos, y criterios NOM-034-STPS-2016.', 'ambos', 'U', 'U', 'U', false),
  ('norm_sistema', 'normatividad', 40, 'Uso del sistema interno de Reclutamiento', 'Captura y mantiene al día Candidatos, Vacantes, Kanban, Tabulador y Reporte diario sin omisiones.', 'ambos', 'L', 'U', 'U', false),
  ('atr_publicacion', 'atraccion', 10, 'Publicación de vacantes en fuentes base', 'Verifica confirmación de plantilla o RG-ADM-007 + RG-ADM-005 (nueva plaza) y publica en Indeed, OCC, Facebook, medios internos y ferias.', 'ambos', 'U', 'U', 'U', false),
  ('atr_cribado', 'atraccion', 20, 'Cribado de solicitudes contra descriptivo', 'Filtra currículums y solicitudes comparando escolaridad, experiencia y requisitos del descriptivo RG-ADM-005.', 'ambos', 'U', 'U', 'U', false),
  ('atr_busqueda_directa', 'atraccion', 30, 'Búsqueda directa y fuentes especializadas', 'Ejecuta búsqueda activa en bolsas y redes para puestos técnicos, administrativos y de difícil cobertura.', 'ambos', 'I', 'L', 'U', false),
  ('atr_convenios_agencias', 'atraccion', 40, 'Convenios escolares y verificación de agencias', 'Da seguimiento a alianzas educativas, homologa filtros y verifica política de prevención de trabajo forzado/infantil en proveedores externos.', 'analista_a', 'I', 'L', 'L', false),
  ('sel_filtro_inicial', 'seleccion', 10, 'Filtro telefónico y entrevista inicial', 'Valida disponibilidad, salario contra tabulador, mayoría de edad (18+), cuestionario de salud/examen médico y cita con pase de entrevista.', 'ambos', 'L', 'U', 'U', false),
  ('sel_referencias_buro', 'seleccion', 20, 'Referencias (RG-REC-041), buró y socioeconómicos', 'Aplica RG-REC-041; gestiona socioeconómico y buró laboral (admin/técnicos/jefes/gerencias) o buró de crédito, licencia y valoración médica (choferes).', 'ambos', 'L', 'U', 'U', false),
  ('sel_psico_operativos', 'seleccion', 30, 'Pruebas psicométricas para operativos', 'Aplica y califica Conocimientos Básicos de Matemáticas (RG-REC-006) y Prueba de Machover (RG-REC-008).', 'ambos', 'L', 'U', 'U', false),
  ('sel_psico_completa', 'seleccion', 40, 'Batería psicométrica completa e interpretación', 'Aplica e interpreta Matemáticas, Machover, Perfil Laboral / Kostick (RG-REC-007), Test de Zavic y Cleaver para administrativos, técnicos, jefes y gerencias.', 'ambos', 'I', 'L', 'U', false),
  ('sel_entrevista_competencias', 'seleccion', 50, 'Entrevista por competencias y alineación con cliente interno', 'Revisa el descriptivo con el jefe solicitante y realiza entrevistas estructuradas validando compatibilidad técnica y laboral.', 'ambos', 'I', 'L', 'U', false),
  ('sel_informes_ternas', 'seleccion', 60, 'Informe de evaluación, ternas y RG-ADM-027', 'Integra informes, presenta ternas, agenda entrevistas con líderes y recaba el formato RG-ADM-027 (Reporte de Entrevista) firmado.', 'ambos', 'I', 'L', 'U', false),
  ('sel_notificacion', 'seleccion', 70, 'Notificación formal de aceptación o cierre documentado', 'Comunica aceptación con condiciones autorizadas y documentos requeridos, o informa oportunamente el rechazo y cierra el proceso documentado.', 'ambos', 'I', 'L', 'U', false),
  ('con_expediente', 'contratacion', 10, 'Integración de expediente en orden (18 puntos)', 'Arma el expediente en el orden de IT-ADM-003 (RG-REC-016 sindicalizado / RG-REC-049 no sindicalizado, RG-REC-034, cotejo contra RG-REC-017).', 'ambos', 'L', 'U', 'U', false),
  ('con_nomina_imss', 'contratacion', 20, 'Envío digital a Nóminas CDMX (corte 14:00 h)', 'Escanea expediente completo y lo envía por correo al Auxiliar de Nóminas en CDMX a más tardar a las 14:00 h del Martes o Jueves previo al ingreso.', 'ambos', 'L', 'U', 'U', false),
  ('con_herramientas', 'contratacion', 30, 'Aviso a S&H (EPP), herramientas, credencial y checador', 'Notifica a S&H cantidad, puesto y talla para EPP; toma foto para credencial, recaba RG-REC-052 y registra huellas en reloj checador el día de ingreso.', 'ambos', 'U', 'U', 'U', false),
  ('con_firma_contrato', 'contratacion', 40, 'Entrega y resguardo de contrato, RIT y normas S&H', 'Entrega y explica contrato el día de ingreso, escanea, envía físico a Nóminas CDMX, entrega copia al trabajador y resguarda acuse firmado.', 'ambos', 'I', 'L', 'U', false),
  ('con_induccion', 'contratacion', 50, 'Coordinación de inducción con áreas involucradas', 'Cita al personal a cursos de inducción y coordina previamente con Capacitación, Seguridad e Higiene, Sistemas y líderes de área.', 'ambos', 'L', 'U', 'U', false),
  ('seg_reportes_kpi', 'seguimiento', 10, 'Registro de nuevos ingresos y reportes de indicadores', 'Registra altas en los controles del área y prepara reportes de cobertura, expedientes e ingresos en Excel y sistema.', 'ambos', 'L', 'U', 'U', false),
  ('seg_faltas_atencion', 'seguimiento', 20, 'Seguimiento a faltas y atención a colaboradores', 'Da seguimiento oportuno a faltas del personal y orienta consultas o trámites generales canalizando casos especiales.', 'ambos', 'L', 'U', 'U', false),
  ('seg_ajuste_temprano', 'seguimiento', 30, 'Entrevistas de ajuste post-contratación', 'Aplica entrevistas de seguimiento al personal de nuevo ingreso y detecta riesgos de rotación temprana con jefes directos.', 'ambos', 'I', 'L', 'U', false),
  ('seg_bajas_personal', 'seguimiento', 35, 'Proceso de bajas y entrega de puesto (IT-REC-003)', 'Recaba renuncia de puño y letra con huella sin tachaduras, RG-REC-020, RG-REC-025/026, credencial, EPP, entrega de locker con RG-REC-039 y cincho sin dejar solo al colaborador.', 'ambos', 'I', 'L', 'U', false),
  ('seg_motivacional', 'seguimiento', 40, 'Programa Motivacional y clima (IT-ADM-002)', 'Publica mural mensual de cumpleaños y semestral de desempeño, apoya eventos autorizados documentando resultados, seguimiento <80% y clima laboral (RG-ADM-055).', 'ambos', 'I', 'L', 'U', false)
ON CONFLICT (clave) DO NOTHING;

-- Catálogo inicial de Líneas Rojas (editables desde la app).
INSERT INTO public.iluo_lineas_rojas (clave, orden, titulo, detalle) VALUES
  ('lr_excepcion_documental', 10, 'Excepciones documentales en contratación', 'Solo se puede dar prórroga hasta el día de ingreso a documentos no indispensables. Si falta un documento indispensable no se da el alta, y cualquier excepción requiere autorización del Coordinador.'),
  ('lr_nueva_plaza_reaccion', 15, 'Puestos de nueva creación y Plan de Reacción (outsourcing)', 'Una plaza nueva exige RG-ADM-007, RG-ADM-005 y autorización de Dirección. Activar proveedores externos (Plan de Reacción) solo lo autoriza Jefatura y Gerencia de RH.'),
  ('lr_alertas_validacion', 20, 'Alertas en buró, referencias, psicometría o riesgo legal', 'Cualquier hallazgo en buró laboral/crédito, referencia RG-REC-041 negativa o psicometría fuera de rango se escala. Ante indicio de trabajo forzado o infantil se detiene de inmediato y se notifica a Gerencia de RH.'),
  ('lr_finalistas_tabulador', 30, 'Finalistas clave, tabulador y dictamen de inclusión (NOM-034)', 'Finalistas de puestos clave, ajustes fuera de tabulador y cualquier negativa en casos de discapacidad (requiere dictamen técnico basado en RG-ADM-005) deben escalarse.'),
  ('lr_costos_proveedores', 40, 'Costos, pauta pagada y contratación de proveedores', 'Pautas pagadas en Indeed, OCC o Facebook, estudios socioeconómicos fuera de los perfiles definidos en IT-ADM-003 y ferias con costo se autorizan previamente.'),
  ('lr_prioridades_sla', 50, 'Cambios de prioridad, escalamientos y SLA de 12 días', 'Reasignar vacantes entre analistas, resolver desacuerdos con jefes de área o atender vacantes próximas a superar los 12 días de cobertura se revisa con el Coordinador.'),
  ('lr_reportes_jefatura', 60, 'Envío oficial de indicadores a Jefatura de RH', 'Los analistas capturan y preparan los datos, pero la auditoría de veracidad y entrega oficial de indicadores a Jefatura de RH corresponde al Coordinador.')
ON CONFLICT (clave) DO NOTHING;

-- Batería psicométrica actual (editable desde la app).
INSERT INTO public.iluo_pruebas (clave, orden, nombre, codigo, enfoque, aplica_operativos, aplica_administrativos) VALUES
  ('psico_matematicas', 10, 'Conocimientos Básicos de Matemáticas', 'RG-REC-006', 'Operaciones básicas y problemas aplicados a conteo y empaque.', true, true),
  ('psico_machover', 20, 'Prueba de Machover', 'RG-REC-008', 'Proyectiva de figura humana (ambos sexos) e historia.', true, true),
  ('psico_kostick', 30, 'Perfil Laboral (Kostick)', 'RG-REC-007', 'Estilo de trabajo, liderazgo, detalle y apego a normas (90 pares).', false, true),
  ('psico_zavic', 40, 'Test de Zavic', 'Formato interno', 'Valores morales, legalidad, intereses y criterio ante dilemas (20 reactivos).', false, true),
  ('psico_cleaver', 50, 'Cleaver', 'Formato interno', 'Comportamiento laboral en 24 grupos MAS/MENOS.', false, true)
ON CONFLICT (clave) DO NOTHING;

-- Ritmo operativo del área (editable desde la app).
INSERT INTO public.iluo_reglas_operativas (clave, orden, titulo, valor) VALUES
  ('regla_cobertura', 10, 'Meta de cobertura', '12 días promedio'),
  ('regla_nomina', 20, 'Altas a Nóminas CDMX', 'Martes y Jueves a más tardar 14:00 h'),
  ('regla_ingresos', 30, 'Días de ingreso', 'Miércoles y Viernes'),
  ('regla_fuentes', 40, 'Fuentes activas', 'Indeed, OCC, Facebook, medios internos y ferias')
ON CONFLICT (clave) DO NOTHING;

-- Preguntas clave iniciales (basadas en descriptivos, IT-ADM-003 Rev. 6, batería psicométrica y ritmo operativo).
INSERT INTO public.iluo_preguntas (clave, bloque, etapa, orden, pregunta, opciones, respuesta_correcta, explicacion) VALUES
  (
    'q_dias_nomina_ingreso',
    'contratacion',
    30,
    10,
    '¿En qué días y horario límite se envía el expediente digital al Auxiliar de Nóminas en CDMX y qué días ingresa el personal?',
    '["Lunes y Miércoles antes de las 17:00 h; ingresos Martes y Jueves","Martes y Jueves a más tardar a las 14:00 h; ingresos Miércoles y Viernes","El mismo día del ingreso antes de las 12:00 h; ingresos Miércoles y Viernes","Cualquier día hábil; ingresos solo Lunes"]'::jsonb,
    1,
    'Según IT-ADM-003 (4.11.1), el expediente digital se envía a Nóminas CDMX a más tardar a las 14:00 h del día hábil previo al ingreso (Martes y Jueves para ingresos de Miércoles y Viernes).'
  ),
  (
    'q_pruebas_operativos',
    'seleccion',
    30,
    20,
    '¿Qué pruebas psicométricas aplican para un puesto operativo?',
    '["Batería completa (Matemáticas, Machover, Kostick, Zavic y Cleaver)","Solo Conocimientos Básicos de Matemáticas (RG-REC-006) y Machover (RG-REC-008)","Solo Cleaver y Test de Zavic","Ninguna prueba psicométrica"]'::jsonb,
    1,
    'Los puestos operativos únicamente presentan Matemáticas (RG-REC-006) y Machover (RG-REC-008).'
  ),
  (
    'q_pruebas_admin_tecnicos',
    'seleccion',
    30,
    30,
    '¿A qué niveles de puesto aplica la batería psicométrica completa (Matemáticas, Machover, Perfil Laboral, Zavic y Cleaver)?',
    '["Solo gerencias","Solo personal operativo y técnicos","Administrativos, técnicos, jefes y gerencias","Únicamente administrativos"]'::jsonb,
    2,
    'Administrativos, técnicos, jefes y gerencias llevan las 5 pruebas de la batería completa.'
  ),
  (
    'q_excepcion_documental',
    'contratacion',
    30,
    40,
    'Según IT-ADM-003 (4.9.2), ¿qué procede si a un candidato le falta un documento antes del alta?',
    '["Siempre se da de alta con 15 días de prórroga","Solo se permite prórroga hasta el día de ingreso si es no indispensable; si es indispensable no se da el alta y se escala al Coordinador","Se envía incompleto a Nóminas CDMX para apartar su lugar","Se descarta al candidato automáticamente sin revisar qué documento falta"]'::jsonb,
    1,
    'Los documentos no indispensables pueden tener prórroga hasta el día de ingreso; si falta uno indispensable no procede el alta hasta entregarlo y cualquier excepción se gestiona con el Coordinador.'
  ),
  (
    'q_edad_minima',
    'normatividad',
    30,
    50,
    '¿Se puede contratar o recibir a un menor de 18 años para capacitación o prácticas profesionales?',
    '["Sí, con carta responsiva firmada por sus padres","Sí, únicamente en áreas administrativas","En ningún caso se contrata ni recibe a menores de 18 años, ni para capacitación o prácticas","Sí, si tiene 17 años y está por cumplir 18"]'::jsonb,
    2,
    'IT-ADM-003 (4.8.1): se valida mayoría de edad (18 años o más) con ID oficial vigente; en ningún caso se contrata a menores, incluso para capacitación o prácticas profesionales.'
  ),
  (
    'q_meta_cobertura',
    'normatividad',
    30,
    60,
    '¿Cuál es la meta promedio de días de cobertura establecida para el área de Reclutamiento?',
    '["7 días","12 días","21 días","30 días"]'::jsonb,
    1,
    'La meta operativa del área es de 12 días de cobertura; vacantes en riesgo de superarla se revisan con el Coordinador.'
  ),
  (
    'q_formatos_sindicalizado',
    'contratacion',
    30,
    70,
    '¿Qué formatos de Información General de Personal de Nuevo Ingreso corresponden a sindicalizado y no sindicalizado?',
    '["RG-REC-016 para sindicalizado y RG-REC-049 para no sindicalizado","RG-REC-041 para sindicalizado y RG-REC-034 para no sindicalizado","RG-ADM-005 para sindicalizado y RG-ADM-007 para no sindicalizado","Se usa el mismo formato RG-REC-017 para ambos"]'::jsonb,
    0,
    'IT-ADM-003 (4.9.1): RG-REC-016 corresponde a personal sindicalizado y RG-REC-049 a personal no sindicalizado.'
  ),
  (
    'q_baja_documentos_entrevista',
    'seguimiento',
    30,
    80,
    'Según IT-REC-003, ¿qué requisitos obligatorios debe cumplir la baja de un colaborador?',
    '["Solo firmar un correo de renuncia y devolver su uniforme","Renuncia de puño y letra sin borraduras ni tachaduras con firma y huella, RG-REC-020 (Entrevista de salida) y RG-REC-025 (admin) o RG-REC-026 (operativo)","Entrevista de salida solo si es renuncia voluntaria","Únicamente entregar la credencial en vigilancia"]'::jsonb,
    1,
    'IT-REC-003 (2.1.1 a 2.1.3): la renuncia va de puño y letra con firma y huella sin tachaduras; se aplica RG-REC-020 siempre, más RG-REC-025 (administrativos) o RG-REC-026 (operativos).'
  ),
  (
    'q_evaluacion_choferes',
    'seleccion',
    60,
    10,
    'Además del estudio socioeconómico, ¿qué validaciones específicas exige IT-ADM-003 (4.5.4) para el puesto de Chofer?',
    '["Solo consulta de buró laboral","Consulta de buró de crédito, licencia de conducir vigente conforme al perfil y valoración médica específica","Únicamente prueba de manejo interna","Solo referencias laborales RG-REC-041"]'::jsonb,
    1,
    'A diferencia de administrativos/técnicos/jefes (buró laboral), los choferes requieren estudio socioeconómico, consulta de buró de crédito, licencia vigente y valoración médica específica.'
  ),
  (
    'q_reporte_entrevista_area',
    'seleccion',
    60,
    20,
    'Cuando un candidato administrativo o técnico tiene entrevista con el responsable del área solicitante, ¿qué formato debe llenar el líder y entregar a R&S?',
    '["RG-REC-034 Propuesta Económica","RG-ADM-027 Reporte de Entrevista","RG-REC-052 Responsiva","Solo un mensaje de confirmación por correo"]'::jsonb,
    1,
    'IT-ADM-003 (4.6.2): el responsable del área debe llenar el formato RG-ADM-027 (Reporte de Entrevista) y entregarlo a Reclutamiento y Selección.'
  ),
  (
    'q_notificacion_seh',
    'contratacion',
    60,
    30,
    '¿Qué datos debe informar Reclutamiento al encargado de Seguridad e Higiene antes del ingreso?',
    '["Solo el nombre completo de los candidatos","Número de personas contratadas, puesto y talla para gestionar el EPP","Únicamente la fecha de nacimiento y CURP","No corresponde notificar a Seguridad e Higiene"]'::jsonb,
    1,
    'IT-ADM-003 (4.12.1): se informa número de personas contratadas, puesto y talla para que S&H gestione el EPP conforme al análisis de riesgos.'
  ),
  (
    'q_dia_ingreso_contrato_checador',
    'contratacion',
    60,
    40,
    'El día de ingreso, ¿qué acciones operativas debe completar R&S respecto al contrato, credencial y asistencia?',
    '["Solo entregar el contrato sin acuse y pedir al supervisor que dé de alta la huella","Escanear contrato firmado, enviar físico a Nóminas CDMX, entregar copia con acuse, recabar RG-REC-052 de credencial y registrar huellas en reloj checador","Archivar el contrato sin firma hasta el primer mes","Mandar al trabajador a Nóminas para que tramite todo"]'::jsonb,
    1,
    'IT-ADM-003 (4.13 a 4.15): firma, escaneo, envío de físico a CDMX, copia con acuse al trabajador, responsiva RG-REC-052 de credencial y registro de huellas en el reloj checador explicando su uso.'
  ),
  (
    'q_baja_credencial_extraviada',
    'seguimiento',
    60,
    50,
    'Si un colaborador que causa baja extravió su credencial de la empresa, ¿qué debe hacer Recursos Humanos según IT-REC-003?',
    '["Ignorar el extravío si ya firmó su renuncia","Recabar una carta responsiva de deslinde firmada por el colaborador y notificar a Vigilancia mediante memorándum","Cobrarle en efectivo antes de dejarlo salir","Pedirle que mande una foto de su INE después"]'::jsonb,
    1,
    'IT-REC-003 (2.1.3 Nota): la entrega de la credencial es obligatoria; en caso de extravío firma carta responsiva de deslinde y RH notifica a Vigilancia por memorándum.'
  ),
  (
    'q_baja_locker_acompanamiento',
    'seguimiento',
    60,
    60,
    'Al presentarse una renuncia o notificarse una baja, ¿qué protocolo debe seguir RH con el colaborador y su locker?',
    '["Dejarlo pasar solo al vestidor y revisar el locker al día siguiente","No dejarlo solo en las instalaciones, acompañarlo a entregar el locker con RG-REC-039, colocar cincho de seguridad y actualizar el control de lockers","Cortar el candado sin presencia del trabajador","Pedir al supervisor que guarde el locker abierto"]'::jsonb,
    1,
    'IT-REC-003 (2.1.6 a 2.1.8): el colaborador no debe permanecer solo en planta; RH lo acompaña al locker con RG-REC-039, coloca cincho de seguridad y actualiza el control.'
  ),
  (
    'q_nueva_creacion_plaza',
    'atraccion',
    90,
    10,
    'Para iniciar el reclutamiento de un puesto de nueva creación o plaza nueva, ¿qué debe entregar previamente el área solicitante?',
    '["Un correo dirigido al analista de reclutamiento","RG-ADM-007 (Solicitud de Personal), RG-ADM-005 (Análisis y Descripción de Puesto) y autorización de la Dirección correspondiente","Solo el tabulador salarial autorizado","Únicamente el formato RG-ADM-005 sin firmas"]'::jsonb,
    1,
    'IT-ADM-003 (4.1.2): para plaza de nueva creación son obligatorios RG-ADM-007, RG-ADM-005 y autorización de la Dirección correspondiente.'
  ),
  (
    'q_deteccion_trabajo_forzado',
    'normatividad',
    90,
    20,
    'Si durante cualquier etapa de selección o referencias (RG-REC-041) se detecta indicio de trabajo forzado, infantil o trata, ¿qué acción corresponde?',
    '["Continuar el proceso y anotarlo al final del expediente","Dar por terminado el proceso de inmediato y notificar a Gerencia de RH (y en su caso Dirección General) para acción correctiva y reporte a autoridades","Solo rechazar al candidato sin dejar registro","Pedirle al candidato que firme una carta aclaratoria"]'::jsonb,
    1,
    'IT-ADM-003 (4.8.5): ante cualquier indicio se detiene de inmediato el proceso y se notifica a Gerencia de Recursos Humanos y, en su caso, a Dirección General.'
  ),
  (
    'q_inclusion_discapacidad',
    'normatividad',
    90,
    30,
    'De acuerdo con IT-ADM-003 (4.16) y NOM-034-STPS-2016, ¿bajo qué condición puede fundarse una negativa de contratación a un candidato con discapacidad?',
    '["Por percepción general del área sobre la dificultad del puesto","Únicamente con un dictamen técnico que acredite incompatibilidad entre la discapacidad y las funciones esenciales del puesto (RG-ADM-005), tras evaluar adaptaciones razonables","No se requiere justificación documentada","Por antigüedad de la vacante"]'::jsonb,
    1,
    'IT-ADM-003 (4.16.2): se evalúa caso por caso con adaptaciones razonables; una negativa debe fundarse en un dictamen técnico basado en el RG-ADM-005.'
  ),
  (
    'q_baja_faltantes_500',
    'seguimiento',
    90,
    40,
    'En un término de contrato con faltante de bienes o EPP mayor a $500.00, ¿qué indica IT-REC-003 (2.2.3)?',
    '["Entregar el finiquito completo y dar 30 días para devolverlo","Posponer la entrega del finiquito hasta la reposición del bien o la firma de convenio de descuento, resolviéndolo a más tardar en la siguiente nómina","Retener el finiquito de forma indefinida","Descontarlo sin convenio firmado"]'::jsonb,
    1,
    'IT-REC-003 (2.2.3): por debajo de $500.00 el Jefe de RH valora entregar anotando faltantes; si supera $500.00 se pospone el finiquito hasta reposición o convenio de descuento (máximo siguiente nómina).'
  ),
  (
    'q_motivacional_desempeno_80',
    'seguimiento',
    90,
    50,
    'Según IT-ADM-002 (Programa Motivacional), ¿con qué personal se realiza un plan de seguimiento de desempeño y qué formatos se usan?',
    '["Con personal por debajo de 80%, usando RG-ADM-062 (administrativo) y RG-ADM-063 (operativo)","Solo con personal por debajo de 60%, usando RG-REC-020","Únicamente con nuevo ingreso, usando RG-ADM-055","Con todo el personal cada mes"]'::jsonb,
    0,
    'IT-ADM-002 (2.2.1 y 2.2.4): la evaluación es semestral (RG-ADM-062 admin / RG-ADM-063 operativo) y se realiza plan de seguimiento con quienes obtengan menos de 80%.'
  ),
  (
    'q_motivacional_asuetos_clima',
    'seguimiento',
    90,
    60,
    '¿Cuáles son los días de asueto interno establecidos en IT-ADM-002 y en qué mes se revisa la encuesta de clima laboral (RG-ADM-055)?',
    '["10 de mayo, 2 de noviembre y 12 de diciembre; encuesta de clima revisada en junio","14 de febrero, 10 de mayo y 24 de diciembre; encuesta revisada en enero","Solo días festivos de ley; encuesta revisada en diciembre","2 de noviembre y 12 de diciembre; encuesta cada dos años"]'::jsonb,
    0,
    'IT-ADM-002 (2.1.1 y 2.5.1): el Gerente/Jefe de RH revisa la encuesta de clima cada junio (seguimiento en RG-ADM-055) y los asuetos internos son 10 de mayo, 2 de noviembre y 12 de diciembre.'
  )
ON CONFLICT (clave) DO NOTHING;

COMMIT;
