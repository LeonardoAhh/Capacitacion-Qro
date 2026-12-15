-- Perfiles de puesto en Supabase (antes en lib/perfil-puesto/perfiles.ts): los edita el dev en
-- Catálogos › Perfiles de puesto. Un perfil sirve para todas las categorías de su puesto: `clave` es
-- el nombre sin categoría, acentos ni guiones ("OPERADOR DE MAQUINA"), igual que puestoBase() en la app.
-- No se borran: desactivar los quita del Perfil de Puesto; las capturas guardadas no cambian.
BEGIN;

-- Suma de los pesos de los requisitos; los de un perfil deben sumar 100.
CREATE OR REPLACE FUNCTION public.perfil_puesto_suma_pesos(requisitos jsonb)
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT coalesce(sum((r->>'peso')::integer), 0)::integer FROM jsonb_array_elements(requisitos) AS r;
$$;

CREATE TABLE IF NOT EXISTS public.perfiles_puesto (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre          text NOT NULL CHECK (length(btrim(nombre)) > 0),
  clave           text NOT NULL UNIQUE CHECK (length(btrim(clave)) > 0),
  -- [{ "requisito": "...", "peso": 30 }, ...]
  requisitos      jsonb NOT NULL CHECK (jsonb_typeof(requisitos) = 'array' AND jsonb_array_length(requisitos) > 0
                    AND public.perfil_puesto_suma_pesos(requisitos) = 100),
  aprobatorio     integer NOT NULL DEFAULT 70 CHECK (aprobatorio BETWEEN 1 AND 100),
  activo          boolean NOT NULL DEFAULT true,
  actualizado_en  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.perfiles_puesto ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.perfiles_puesto TO authenticated;

-- Leen quienes abren Perfil de Puesto (dev, analista y admin); editan solo el dev real, como Catálogos.
DROP POLICY IF EXISTS perfiles_puesto_select ON public.perfiles_puesto;
CREATE POLICY perfiles_puesto_select ON public.perfiles_puesto
  FOR SELECT TO authenticated USING (public.get_my_role() = 'dev');
DROP POLICY IF EXISTS perfiles_puesto_insert ON public.perfiles_puesto;
CREATE POLICY perfiles_puesto_insert ON public.perfiles_puesto
  FOR INSERT TO authenticated WITH CHECK (public.mi_rol() = 'dev');
DROP POLICY IF EXISTS perfiles_puesto_update ON public.perfiles_puesto;
CREATE POLICY perfiles_puesto_update ON public.perfiles_puesto
  FOR UPDATE TO authenticated USING (public.mi_rol() = 'dev') WITH CHECK (public.mi_rol() = 'dev');

CREATE OR REPLACE FUNCTION public.perfiles_puesto_al_editar()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.actualizado_en := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS perfiles_puesto_al_editar_trg ON public.perfiles_puesto;
CREATE TRIGGER perfiles_puesto_al_editar_trg
  BEFORE UPDATE ON public.perfiles_puesto
  FOR EACH ROW EXECUTE FUNCTION public.perfiles_puesto_al_editar();

-- Los 9 perfiles armados con los descriptivos RG-ADM-005 Rev. 2 (2026).
INSERT INTO public.perfiles_puesto (nombre, clave, requisitos, aprobatorio) VALUES
('Operador de Máquina', 'OPERADOR DE MAQUINA', '[{"requisito":"Identifica piezas OK y piezas de scrap","peso":30},{"requisito":"Lee y comprende la instrucción de trabajo","peso":25},{"requisito":"Conoce el uso del equipo de protección","peso":15},{"requisito":"Identifica actos y condiciones inseguras","peso":10},{"requisito":"Disponibilidad para relevos a pie de máquina","peso":10},{"requisito":"Conoce la metodología 5S","peso":10}]'::jsonb, 70),
  ('Operador de Acabados GP12', 'OPERADOR DE ACABADOS GP12', '[{"requisito":"Identifica piezas que no cumplen los requisitos","peso":30},{"requisito":"Lee y comprende la hoja de instrucción de inspección","peso":25},{"requisito":"Comprende una alerta de calidad","peso":10},{"requisito":"Conoce el uso del equipo de protección","peso":15},{"requisito":"Identifica actos y condiciones inseguras","peso":10},{"requisito":"Conoce la metodología 5S","peso":10}]'::jsonb, 70),
  ('Inspector de Calidad', 'INSPECTOR DE CALIDAD', '[{"requisito":"Compara piezas contra la pieza máster e identifica diferencias","peso":25},{"requisito":"Identifica defectos visuales (ráfagas, dispersión, burbujas)","peso":20},{"requisito":"Usa el calibrador (vernier) para medir dimensiones","peso":20},{"requisito":"Lee y comprende la hoja de instrucción de inspección","peso":15},{"requisito":"Conoce el uso del equipo de protección","peso":10},{"requisito":"Identifica actos y condiciones inseguras","peso":5},{"requisito":"Conoce la metodología 5S","peso":5}]'::jsonb, 70),
  ('Auxiliar de Proyectos', 'AUXILIAR DE PROYECTOS', '[{"requisito":"Conoce PPAP","peso":25},{"requisito":"Conoce Core Tools (APQP, FMEA, plan de control, diagrama de flujo)","peso":20},{"requisito":"Interpreta planos y GD&T","peso":20},{"requisito":"Maneja paquetería Office","peso":15},{"requisito":"Lee y escribe inglés (70%)","peso":10},{"requisito":"Identifica actos y condiciones inseguras","peso":5},{"requisito":"Conoce la metodología 5S","peso":5}]'::jsonb, 70),
  ('Auxiliar Administrativo de Taller de Moldes', 'AUXILIAR ADMINISTRATIVO DE TALLER DE MOLDES', '[{"requisito":"Maneja inventarios e insumos","peso":25},{"requisito":"Maneja equipo de cómputo y captura en sistema","peso":20},{"requisito":"Elabora reportes y registros","peso":15},{"requisito":"Conoce el proceso y las máquinas de inyección","peso":15},{"requisito":"Conoce la fabricación de piezas y refacciones para moldes","peso":10},{"requisito":"Conoce la norma IATF 16949:2016","peso":5},{"requisito":"Conoce la metodología 5S","peso":5},{"requisito":"Identifica actos y condiciones inseguras","peso":5}]'::jsonb, 70),
  ('Auxiliar de Almacén', 'AUXILIAR DE ALMACEN', '[{"requisito":"Verifica que el material recibido corresponda con la requisición","peso":25},{"requisito":"Conoce entradas y salidas, acomodo e identificación de materiales","peso":20},{"requisito":"Captura alfanumérica y numérica en equipo de cómputo","peso":15},{"requisito":"Conoce el manejo de inventarios","peso":15},{"requisito":"Conoce el uso del equipo de protección","peso":10},{"requisito":"Identifica actos y condiciones inseguras","peso":5},{"requisito":"Conoce la metodología 5S (deseable)","peso":5},{"requisito":"Maneja montacargas (deseable)","peso":5}]'::jsonb, 70),
  ('Técnico de Mantenimiento', 'TECNICO DE MANTENIMIENTO', '[{"requisito":"Experiencia mínima de 1 año en máquinas de inyección o mantenimiento industrial","peso":25},{"requisito":"Conoce el mantenimiento de máquinas de inyección y equipos periféricos (termorreguladores, secadores, molinos, chillers, robots)","peso":25},{"requisito":"Diagnostica y repara fallas mecánicas y eléctricas","peso":20},{"requisito":"Conoce el uso del equipo de protección","peso":10},{"requisito":"Conoce el mantenimiento de la infraestructura de la planta","peso":5},{"requisito":"Maneja equipo de cómputo y elabora reportes","peso":5},{"requisito":"Identifica actos y condiciones inseguras","peso":5},{"requisito":"Conoce la metodología 5S","peso":5}]'::jsonb, 70),
  ('Auxiliar Administrativo de Mantenimiento', 'AUXILIAR ADMINISTRATIVO DE MANTENIMIENTO', '[{"requisito":"Experiencia en administración y documentación","peso":20},{"requisito":"Maneja paquetería Office","peso":20},{"requisito":"Elabora reportes e indicadores (KPI)","peso":15},{"requisito":"Maneja inventarios e insumos (máximos y mínimos)","peso":15},{"requisito":"Maneja proveedores y el proceso de compra (de la requisición a la factura)","peso":15},{"requisito":"Conoce la norma IATF 16949","peso":5},{"requisito":"Conoce la metodología 5S","peso":5},{"requisito":"Identifica actos y condiciones inseguras","peso":5}]'::jsonb, 70),
  ('Auxiliar de Calidad', 'AUXILIAR DE CALIDAD', '[{"requisito":"Conoce Core Tools (PPAP, APQP, AMEF, plan de control)","peso":20},{"requisito":"Usa equipos de medición (vernier, micrómetro, indicador de alturas)","peso":15},{"requisito":"Conoce la norma IATF 16949:2016 (mínimo 6 meses)","peso":15},{"requisito":"Interpreta planos","peso":10},{"requisito":"Aplica la metodología 8D","peso":10},{"requisito":"Lee, escribe y habla inglés (leer 100%, escribir 80%, hablar 70%)","peso":10},{"requisito":"Conoce el muestreo ANSI/ASQ Z1.4 y las gráficas de control","peso":5},{"requisito":"Maneja paquetería Office","peso":5},{"requisito":"Tiene experiencia en manejo de personal","peso":5},{"requisito":"Identifica actos y condiciones inseguras","peso":5}]'::jsonb, 70)
ON CONFLICT (clave) DO NOTHING;

COMMIT;
