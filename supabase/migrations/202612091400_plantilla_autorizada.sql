-- ============================================================
-- Plantilla autorizada: cuántas personas corresponden a cada puesto en cada área
-- (la "sección" de rys es el área de cp) y cuántas de respaldo.
--
-- Leer: cualquier usuario con sesión (Reclutamiento la usa en el reporte diario).
-- Escribir: solo dev (Ajustes › Avanzado › Catálogos › Plantilla autorizada).
--
-- Al final carga las cantidades que usaba rys en las áreas y puestos que ya existen en cp
-- (comparando nombres sin acentos ni mayúsculas) y muestra los renglones que no encontraron
-- su área o su puesto. Se puede volver a correr: no pisa cantidades ya editadas.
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

-- Misma definición que en 202612031300_catalogos_renombrar.sql; se repite por si esa aún no se corrió.
CREATE OR REPLACE FUNCTION public.clave_catalogo(valor text)
RETURNS text
LANGUAGE SQL
IMMUTABLE
AS $$
  SELECT upper(translate(btrim(coalesce(valor, '')), 'ÁÉÍÓÚÜáéíóúü', 'AEIOUUaeiouu'));
$$;

CREATE TABLE IF NOT EXISTS public.plantilla_autorizada (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  area_id     uuid NOT NULL REFERENCES public.areas(id) ON DELETE CASCADE,
  position_id uuid NOT NULL REFERENCES public.positions(id) ON DELETE CASCADE,
  autorizados integer NOT NULL DEFAULT 0 CHECK (autorizados >= 0),
  respaldo    integer NOT NULL DEFAULT 0 CHECK (respaldo >= 0),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (area_id, position_id)
);

-- Área y puesto deben ser del mismo departamento.
CREATE OR REPLACE FUNCTION public.plantilla_autorizada_mismo_departamento()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF (SELECT department_id FROM areas WHERE id = NEW.area_id)
     IS DISTINCT FROM (SELECT department_id FROM positions WHERE id = NEW.position_id) THEN
    RAISE EXCEPTION 'El puesto no pertenece al departamento del área' USING ERRCODE = '23514';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS plantilla_autorizada_validar ON public.plantilla_autorizada;
CREATE TRIGGER plantilla_autorizada_validar
  BEFORE INSERT OR UPDATE ON public.plantilla_autorizada
  FOR EACH ROW EXECUTE FUNCTION public.plantilla_autorizada_mismo_departamento();

ALTER TABLE public.plantilla_autorizada ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.plantilla_autorizada FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.plantilla_autorizada TO authenticated;

DROP POLICY IF EXISTS plantilla_autorizada_select ON public.plantilla_autorizada;
CREATE POLICY plantilla_autorizada_select ON public.plantilla_autorizada
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS plantilla_autorizada_insert ON public.plantilla_autorizada;
CREATE POLICY plantilla_autorizada_insert ON public.plantilla_autorizada
  FOR INSERT TO authenticated WITH CHECK (public.mi_rol() = 'dev');
DROP POLICY IF EXISTS plantilla_autorizada_update ON public.plantilla_autorizada;
CREATE POLICY plantilla_autorizada_update ON public.plantilla_autorizada
  FOR UPDATE TO authenticated USING (public.mi_rol() = 'dev') WITH CHECK (public.mi_rol() = 'dev');
DROP POLICY IF EXISTS plantilla_autorizada_delete ON public.plantilla_autorizada;
CREATE POLICY plantilla_autorizada_delete ON public.plantilla_autorizada
  FOR DELETE TO authenticated USING (public.mi_rol() = 'dev');

-- ─── Cantidades de rys (src/lib/constants.ts, PLANTILLA_AUTORIZADA) ───
-- Sin ON COMMIT DROP: el editor de Supabase confirma cada instrucción y la tabla se perdería antes de usarse.
-- Es temporal: desaparece al cerrar la conexión.
DROP TABLE IF EXISTS pg_temp.rys_plantilla;
CREATE TEMP TABLE rys_plantilla (area_rys text, seccion text, puesto text, autorizados int, respaldo int);
INSERT INTO rys_plantilla VALUES
  ('ALMACÉN', 'ALMACÉN', 'JEFE DE ALMACÉN', 1, 0),
  ('ALMACÉN', 'ALMACÉN', 'AUXILIAR ADMINISTRATIVO DE ALMACÉN', 2, 0),
  ('ALMACÉN', 'ALMACÉN 1ER TURNO', 'AUXILIAR DE ALMACÉN', 7, 0),
  ('ALMACÉN', 'ALMACÉN 1ER TURNO', 'ALMACENISTA DE MATERIA PRIMA', 1, 0),
  ('ALMACÉN', 'ALMACÉN 2DO TURNO', 'ALMACENISTA DE MATERIA PRIMA', 1, 0),
  ('ALMACÉN', 'ALMACÉN 2DO TURNO', 'AUXILIAR DE ALMACÉN', 5, 0),
  ('CALIDAD', 'A. CALIDAD 1ER TURNO', 'OPERADOR DE ACABADOS GP-12', 16, 2),
  ('CALIDAD', 'A. CALIDAD 1ER TURNO', 'OPERADOR DE TAMPOGRAFÍA', 6, 0),
  ('CALIDAD', 'A. CALIDAD 2DO. TURNO', 'OPERADOR DE ACABADOS GP-12', 16, 4),
  ('CALIDAD', 'A. CALIDAD 2DO. TURNO', 'OPERADOR DE TAMPOGRAFÍA', 6, 0),
  ('CALIDAD', 'A. CALIDAD 3ER. TURNO', 'OPERADOR DE TAMPOGRAFÍA', 3, 0),
  ('CALIDAD', 'CALIDAD ADMTVO', 'GERENTE DE CALIDAD', 1, 0),
  ('CALIDAD', 'CALIDAD ADMTVO', 'INGENIERO DE CALIDAD', 2, 0),
  ('CALIDAD', 'CALIDAD ADMTVO', 'SUPERVISOR DE ACABADOS - GP12', 2, 0),
  ('CALIDAD', 'CALIDAD ADMTVO', 'INGENIERO DE CALIDAD PROCESOS A', 1, 0),
  ('CALIDAD', 'CALIDAD ADMTVO', 'INSPECTOR DE CALIDAD', 16, 4),
  ('CALIDAD', 'CALIDAD ADMTVO', 'AUXILIAR DE CALIDAD', 1, 0),
  ('CALIDAD', 'METROLOGÍA', 'METRÓLOGO', 15, 0),
  ('CALIDAD', 'METROLOGÍA', 'JEFE DE METROLOGÍA', 1, 0),
  ('GERENCIA', 'GERENCIA', 'GERENTE DE PLANTA', 1, 0),
  ('LOGISTICA', 'LOGISTICA', 'JEFE DE LOGISTICA', 1, 0),
  ('MANTENIMIENTO', 'MANTENIMIENTO', 'JEFE DE MANTENIMIENTO', 1, 0),
  ('MANTENIMIENTO', 'MANTENIMIENTO', 'AUXILIAR ADMINISTRATIVO DE MANTENIMIENTO', 1, 0),
  ('MANTENIMIENTO', 'MANTENIMIENTO', 'TÉCNICO ESPECIALISTA DE MANTENIMIENTO', 1, 0),
  ('MANTENIMIENTO', 'MANTENIMIENTO', 'TECNICO DE MANTENIMIENTO DE EDIFICIOS', 1, 0),
  ('MANTENIMIENTO', 'MANTENIMIENTO', 'TÉCNICO DE MANTENIMIENTO', 8, 0),
  ('MANTENIMIENTO', 'MANTENIMIENTO', 'AUXILIAR DE MANTENIMIENTO', 3, 0),
  ('TALLER DE MOLDES', 'MOLDES', 'JEFE DE TALLER DE MOLDES', 1, 0),
  ('TALLER DE MOLDES', 'MOLDES', 'COORDINADOR DE TALLER DE MOLDES', 1, 0),
  ('TALLER DE MOLDES', 'MOLDES', 'AUXILIAR ADMINISTRATIVO DE TALLER DE MOLDES', 1, 0),
  ('TALLER DE MOLDES', 'MOLDES', 'TÉCNICO DE MOLDES', 11, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 1ER. TURNO', 'AUXILIAR DE SUPERVISOR', 1, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 1ER. TURNO', 'CHECK LIST', 1, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 1ER. TURNO', 'PREPARADOR', 2, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 1ER. TURNO', 'MATERIALISTA', 2, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 1ER. TURNO', 'AUXILIAR DE BÁSCULA', 1, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 1ER. TURNO', 'CAPTURISTA RPS', 2, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 1ER. TURNO', 'AUXILIAR SCRAP', 1, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 1ER. TURNO', 'OPERADOR DE MÁQUINA', 30, 4),
  ('PRODUCCIÓN', 'PRODUCCIÓN 1ER. TURNO (STARLITE)', 'OPERADOR DE MÁQUINA', 12, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 2o. TURNO', 'AUXILIAR DE SUPERVISOR', 1, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 2o. TURNO', 'CHECK LIST', 1, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 2o. TURNO', 'PREPARADOR', 2, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 2o. TURNO', 'MATERIALISTA', 2, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 2o. TURNO', 'AUXILIAR DE BÁSCULA', 1, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 2o. TURNO', 'CAPTURISTA RPS', 1, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 2o. TURNO', 'OPERADOR DE MÁQUINA', 30, 4),
  ('PRODUCCIÓN', 'PRODUCCIÓN 2o. TURNO (STARLITE)', 'OPERADOR DE MÁQUINA', 5, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 3ER. TURNO', 'AUXILIAR DE SUPERVISOR', 1, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 3ER. TURNO', 'CHECK LIST', 1, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 3ER. TURNO', 'PREPARADOR', 2, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 3ER. TURNO', 'MATERIALISTA', 2, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 3ER. TURNO', 'AUXILIAR DE BÁSCULA', 1, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 3ER. TURNO', 'OPERADOR DE MÁQUINA', 30, 3),
  ('PRODUCCIÓN', 'PRODUCCIÓN 4o. TURNO', 'AUXILIAR DE SUPERVISOR', 1, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 4o. TURNO', 'CHECK LIST', 1, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 4o. TURNO', 'PREPARADOR', 2, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 4o. TURNO', 'MATERIALISTA', 2, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 4o. TURNO', 'AUXILIAR DE BÁSCULA', 1, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 4o. TURNO', 'CAPTURISTA RPS', 1, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN 4o. TURNO', 'OPERADOR DE MÁQUINA', 30, 2),
  ('PRODUCCIÓN', 'PRODUCCIÓN ADMTVO', 'GERENTE DE PRODUCCION', 1, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN ADMTVO', 'JEFE DE PROCESO', 1, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN ADMTVO', 'INGENIERO DE PROCESO', 4, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN ADMTVO', 'PLANEADOR DE PRODUCCIÓN', 1, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN ADMTVO', 'SUPERVISOR DE PRODUCCIÓN', 14, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN ADMTVO', 'ASISTENTE DE PRODUCCIÓN', 2, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN MONTAJE', 'SUPERVISOR DE MONTAJE DE MOLDES', 1, 0),
  ('PRODUCCIÓN', 'PRODUCCIÓN MONTAJE', 'MONTADOR DE MOLDES', 7, 2),
  ('PROYECTOS', 'PROYECTOS', 'LIDER DE PROYECTOS', 3, 0),
  ('PROYECTOS', 'PROYECTOS', 'LIDER DE COTIZACIONES', 1, 0),
  ('PROYECTOS', 'PROYECTOS', 'INGENIERO DE PROYECTOS', 3, 0),
  ('PROYECTOS', 'PROYECTOS', 'AUXILIAR DE PROYECTOS', 2, 0),
  ('RECURSOS HUMANOS', 'RECURSOS HUMANOS', 'JEFE DE RECURSOS HUMANOS', 1, 0),
  ('RECURSOS HUMANOS', 'RECURSOS HUMANOS', 'COORDINADOR DE RECLUTAMIENTO Y SELECCIÓN', 1, 0),
  ('RECURSOS HUMANOS', 'RECURSOS HUMANOS', 'ANALISTA DE SEGURIDAD E HIGIENE', 1, 0),
  ('RECURSOS HUMANOS', 'RECURSOS HUMANOS', 'ANALISTA DE CAPACITACIÓN', 1, 0),
  ('RECURSOS HUMANOS', 'RECURSOS HUMANOS', 'ANALISTA DE RECLUTAMIENTO Y SELECCIÓN', 2, 0),
  ('RECURSOS HUMANOS', 'RECURSOS HUMANOS', 'ANALISTA DE RECURSOS HUMANOS', 1, 0),
  ('RECURSOS HUMANOS', 'RECURSOS HUMANOS', 'ASISTENTE DE RECURSOS HUMANOS', 1, 0),
  ('RECURSOS HUMANOS', 'RECURSOS HUMANOS', 'AUXILIAR DE LIMPIEZA', 4, 0),
  ('SGI', 'SGI', 'COORDINADOR DE SGI', 1, 0),
  ('SGI', 'SGI', 'AUXILIAR DEL SGI', 1, 0),
  ('SISTEMAS', 'SISTEMAS', 'COORDINADOR DE RPS', 1, 0),
  ('SISTEMAS', 'SISTEMAS', 'AUXILIAR PROGRAMADOR', 1, 0),
  ('COMERCIAL', 'VENTAS', 'GERENCIA COMERCIAL', 1, 0)
;

INSERT INTO public.plantilla_autorizada (area_id, position_id, autorizados, respaldo)
SELECT a.id, p.id, r.autorizados, r.respaldo
FROM rys_plantilla r
JOIN public.areas a ON public.clave_catalogo(a.name) = public.clave_catalogo(r.seccion)
JOIN public.positions p ON public.clave_catalogo(p.name) = public.clave_catalogo(r.puesto) AND p.department_id = a.department_id
ON CONFLICT (area_id, position_id) DO NOTHING;

COMMIT;

-- Renglones de rys que no se cargaron: crea el área o el puesto en Catálogos y vuelve a correr.
SELECT r.seccion, r.puesto, r.autorizados, r.respaldo,
  CASE WHEN NOT EXISTS (SELECT 1 FROM public.areas a WHERE public.clave_catalogo(a.name) = public.clave_catalogo(r.seccion))
    THEN 'No existe el área en cp' ELSE 'No existe el puesto en el departamento de esa área' END AS motivo
FROM rys_plantilla r
WHERE NOT EXISTS (
  SELECT 1 FROM public.areas a
  JOIN public.positions p ON p.department_id = a.department_id AND public.clave_catalogo(p.name) = public.clave_catalogo(r.puesto)
  WHERE public.clave_catalogo(a.name) = public.clave_catalogo(r.seccion)
)
ORDER BY r.seccion, r.puesto;
