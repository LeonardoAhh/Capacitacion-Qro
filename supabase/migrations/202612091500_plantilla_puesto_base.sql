-- ============================================================
-- Plantilla autorizada por puesto base (sin nivel): "OPERADOR DE MÁQUINA" cubre A, B, C y D.
-- Corre después de 202612091400_plantilla_autorizada.sql. Se puede volver a correr.
--
-- 1. Cambia position_id por el nombre del puesto base (los renglones ya cargados se conservan).
-- 2. Crea lo acordado que faltaba en cp: áreas ALMACÉN 1ER/2DO TURNO y PRODUCCIÓN 1ER/2DO TURNO
--    (STARLITE), el puesto OPERADOR DE TAMPOGRAFÍA en Calidad y el departamento VENTAS con su
--    área y el puesto GERENCIA COMERCIAL.
-- 3. Carga las cantidades de rys con las equivalencias de nombres aprobadas y muestra lo que no entró.
-- ============================================================
BEGIN;

-- Nombre sin el nivel final (" A", " B"…), como llave sin acentos ni mayúsculas.
CREATE OR REPLACE FUNCTION public.clave_puesto_base(valor text)
RETURNS text
LANGUAGE SQL
IMMUTABLE
AS $$
  SELECT public.clave_catalogo(regexp_replace(btrim(coalesce(valor, '')), '\s+[A-Za-z]$', ''));
$$;

-- ─── 1. De puesto con nivel a puesto base ────────────────────────
ALTER TABLE public.plantilla_autorizada ADD COLUMN IF NOT EXISTS puesto text;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'plantilla_autorizada' AND column_name = 'position_id') THEN
    UPDATE public.plantilla_autorizada pa
    SET puesto = regexp_replace(btrim(p.name), '\s+[A-Za-z]$', '')
    FROM public.positions p
    WHERE p.id = pa.position_id AND pa.puesto IS NULL;

    -- Dos niveles del mismo puesto en un área quedan en uno: se conserva el de más autorizados.
    DELETE FROM public.plantilla_autorizada pa
    USING public.plantilla_autorizada otro
    WHERE pa.area_id = otro.area_id
      AND public.clave_catalogo(pa.puesto) = public.clave_catalogo(otro.puesto)
      AND (pa.autorizados, pa.id::text) < (otro.autorizados, otro.id::text);

    ALTER TABLE public.plantilla_autorizada DROP COLUMN position_id;
  END IF;
END $$;

ALTER TABLE public.plantilla_autorizada ALTER COLUMN puesto SET NOT NULL;
DROP INDEX IF EXISTS public.plantilla_autorizada_area_puesto;
CREATE UNIQUE INDEX plantilla_autorizada_area_puesto ON public.plantilla_autorizada (area_id, public.clave_catalogo(puesto));

-- El puesto base debe existir (en algún nivel) en el departamento del área.
CREATE OR REPLACE FUNCTION public.plantilla_autorizada_mismo_departamento()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.puesto := upper(regexp_replace(btrim(NEW.puesto), '\s+[A-Za-z]$', ''));
  IF NOT EXISTS (
    SELECT 1 FROM areas a JOIN positions p ON p.department_id = a.department_id
    WHERE a.id = NEW.area_id AND public.clave_puesto_base(p.name) = public.clave_catalogo(NEW.puesto)
  ) THEN
    RAISE EXCEPTION 'El puesto no existe en el departamento del área' USING ERRCODE = '23514';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- ─── 2. Catálogo acordado que faltaba ────────────────────────────
INSERT INTO public.departments (name)
SELECT 'VENTAS' WHERE NOT EXISTS (SELECT 1 FROM public.departments WHERE public.clave_catalogo(name) = 'VENTAS');

INSERT INTO public.areas (department_id, name)
SELECT d.id, nueva.area
FROM (VALUES
  ('ALMACÉN', 'ALMACÉN 1ER TURNO'),
  ('ALMACÉN', 'ALMACÉN 2DO TURNO'),
  ('PRODUCCIÓN', 'PRODUCCIÓN 1ER TURNO (STARLITE)'),
  ('PRODUCCIÓN', 'PRODUCCIÓN 2DO TURNO (STARLITE)'),
  ('VENTAS', 'VENTAS')
) AS nueva(departamento, area)
JOIN public.departments d ON public.clave_catalogo(d.name) = public.clave_catalogo(nueva.departamento)
WHERE NOT EXISTS (SELECT 1 FROM public.areas a WHERE a.department_id = d.id AND public.clave_catalogo(a.name) = public.clave_catalogo(nueva.area));

INSERT INTO public.positions (department_id, name)
SELECT d.id, nuevo.puesto
FROM (VALUES
  ('CALIDAD', 'OPERADOR DE TAMPOGRAFÍA'),
  ('VENTAS', 'GERENCIA COMERCIAL')
) AS nuevo(departamento, puesto)
JOIN public.departments d ON public.clave_catalogo(d.name) = public.clave_catalogo(nuevo.departamento)
WHERE NOT EXISTS (SELECT 1 FROM public.positions p WHERE p.department_id = d.id AND public.clave_puesto_base(p.name) = public.clave_catalogo(nuevo.puesto));

COMMIT;

-- ─── 3. Cantidades de rys con sus equivalencias en cp ────────────
-- Temporal sin ON COMMIT DROP: el editor de Supabase confirma cada instrucción.
DROP TABLE IF EXISTS pg_temp.rys_plantilla;
CREATE TEMP TABLE rys_plantilla (seccion_rys text, puesto_rys text, area text, puesto text, autorizados int, respaldo int);
INSERT INTO rys_plantilla VALUES
  ('ALMACÉN', 'JEFE DE ALMACÉN', 'ALMACÉN', 'JEFE DE ALMACÉN', 1, 0),
  ('ALMACÉN', 'AUXILIAR ADMINISTRATIVO DE ALMACÉN', 'ALMACÉN', 'AUXILIAR ADMINISTRATIVO DE ALMACÉN', 2, 0),
  ('ALMACÉN 1ER TURNO', 'AUXILIAR DE ALMACÉN', 'ALMACÉN 1ER TURNO', 'AUXILIAR DE ALMACÉN', 7, 0),
  ('ALMACÉN 1ER TURNO', 'ALMACENISTA DE MATERIA PRIMA', 'ALMACÉN 1ER TURNO', 'ALMACENISTA DE MATERIA PRIMA', 1, 0),
  ('ALMACÉN 2DO TURNO', 'ALMACENISTA DE MATERIA PRIMA', 'ALMACÉN 2DO TURNO', 'ALMACENISTA DE MATERIA PRIMA', 1, 0),
  ('ALMACÉN 2DO TURNO', 'AUXILIAR DE ALMACÉN', 'ALMACÉN 2DO TURNO', 'AUXILIAR DE ALMACÉN', 5, 0),
  ('A. CALIDAD 1ER TURNO', 'OPERADOR DE ACABADOS GP-12', 'A. CALIDAD 1ER TURNO', 'OPERADOR DE ACABADOS - GP12', 16, 2),
  ('A. CALIDAD 1ER TURNO', 'OPERADOR DE TAMPOGRAFÍA', 'A. CALIDAD 1ER TURNO', 'OPERADOR DE TAMPOGRAFÍA', 6, 0),
  ('A. CALIDAD 2DO. TURNO', 'OPERADOR DE ACABADOS GP-12', 'A. CALIDAD 2DO TURNO', 'OPERADOR DE ACABADOS - GP12', 16, 4),
  ('A. CALIDAD 2DO. TURNO', 'OPERADOR DE TAMPOGRAFÍA', 'A. CALIDAD 2DO TURNO', 'OPERADOR DE TAMPOGRAFÍA', 6, 0),
  ('A. CALIDAD 3ER. TURNO', 'OPERADOR DE TAMPOGRAFÍA', 'A. CALIDAD 3ER TURNO', 'OPERADOR DE TAMPOGRAFÍA', 3, 0),
  ('CALIDAD ADMTVO', 'GERENTE DE CALIDAD', 'CALIDAD ADMINISTRATIVO', 'GERENTE DE CALIDAD', 1, 0),
  ('CALIDAD ADMTVO', 'INGENIERO DE CALIDAD', 'CALIDAD ADMINISTRATIVO', 'INGENIERO DE CALIDAD', 2, 0),
  ('CALIDAD ADMTVO', 'SUPERVISOR DE ACABADOS - GP12', 'CALIDAD ADMINISTRATIVO', 'SUPERVISOR DE ACABADOS - GP12', 2, 0),
  ('CALIDAD ADMTVO', 'INGENIERO DE CALIDAD PROCESOS A', 'CALIDAD ADMINISTRATIVO', 'INGENIERO DE CALIDAD PROCESOS A', 1, 0),
  ('CALIDAD ADMTVO', 'INSPECTOR DE CALIDAD', 'CALIDAD ADMINISTRATIVO', 'INSPECTOR DE CALIDAD', 16, 4),
  ('CALIDAD ADMTVO', 'AUXILIAR DE CALIDAD', 'CALIDAD ADMINISTRATIVO', 'AUXILIAR DE CALIDAD', 1, 0),
  ('METROLOGÍA', 'METRÓLOGO', 'METROLOGÍA', 'METRÓLOGO', 15, 0),
  ('METROLOGÍA', 'JEFE DE METROLOGÍA', 'METROLOGÍA', 'JEFE DE METROLOGÍA', 1, 0),
  ('GERENCIA', 'GERENTE DE PLANTA', 'GERENCIA DE PLANTA', 'GERENTE DE PLANTA', 1, 0),
  ('LOGISTICA', 'JEFE DE LOGISTICA', 'LOGISTICA', 'JEFE DE LOGISTICA', 1, 0),
  ('MANTENIMIENTO', 'JEFE DE MANTENIMIENTO', 'MANTENIMIENTO', 'JEFE DE MANTENIMIENTO', 1, 0),
  ('MANTENIMIENTO', 'AUXILIAR ADMINISTRATIVO DE MANTENIMIENTO', 'MANTENIMIENTO', 'AUXILIAR ADMINISTRATIVO DE MANTENIMIENTO', 1, 0),
  ('MANTENIMIENTO', 'TÉCNICO ESPECIALISTA DE MANTENIMIENTO', 'MANTENIMIENTO', 'TÉCNICO ESPECIALISTA DE MANTENIMIENTO', 1, 0),
  ('MANTENIMIENTO', 'TECNICO DE MANTENIMIENTO DE EDIFICIOS', 'MANTENIMIENTO', 'TECNICO DE MANTENIMIENTO DE EDIFICIOS', 1, 0),
  ('MANTENIMIENTO', 'TÉCNICO DE MANTENIMIENTO', 'MANTENIMIENTO', 'TÉCNICO DE MANTENIMIENTO', 8, 0),
  ('MANTENIMIENTO', 'AUXILIAR DE MANTENIMIENTO', 'MANTENIMIENTO', 'AUXILIAR DE MANTENIMIENTO', 3, 0),
  ('MOLDES', 'JEFE DE TALLER DE MOLDES', 'MOLDES', 'JEFE DE TALLER DE MOLDES', 1, 0),
  ('MOLDES', 'COORDINADOR DE TALLER DE MOLDES', 'MOLDES', 'COORDINADOR DE TALLER DE MOLDES', 1, 0),
  ('MOLDES', 'AUXILIAR ADMINISTRATIVO DE TALLER DE MOLDES', 'MOLDES', 'AUXILIAR ADMINISTRATIVO DE TALLER DE MOLDES', 1, 0),
  ('MOLDES', 'TÉCNICO DE MOLDES', 'MOLDES', 'TÉCNICO DE MOLDES', 11, 0),
  ('PRODUCCIÓN 1ER. TURNO', 'AUXILIAR DE SUPERVISOR', 'PRODUCCIÓN 1ER TURNO', 'AUXILIAR DE SUPERVISOR', 1, 0),
  ('PRODUCCIÓN 1ER. TURNO', 'CHECK LIST', 'PRODUCCIÓN 1ER TURNO', 'CHECK LIST', 1, 0),
  ('PRODUCCIÓN 1ER. TURNO', 'PREPARADOR', 'PRODUCCIÓN 1ER TURNO', 'PREPARADOR', 2, 0),
  ('PRODUCCIÓN 1ER. TURNO', 'MATERIALISTA', 'PRODUCCIÓN 1ER TURNO', 'MATERIALISTA', 2, 0),
  ('PRODUCCIÓN 1ER. TURNO', 'AUXILIAR DE BÁSCULA', 'PRODUCCIÓN 1ER TURNO', 'AUXILIAR DE BÁSCULA', 1, 0),
  ('PRODUCCIÓN 1ER. TURNO', 'CAPTURISTA RPS', 'PRODUCCIÓN 1ER TURNO', 'CAPTURISTA RPS', 2, 0),
  ('PRODUCCIÓN 1ER. TURNO', 'AUXILIAR SCRAP', 'PRODUCCIÓN 1ER TURNO', 'AUXILIAR DE SCRAP', 1, 0),
  ('PRODUCCIÓN 1ER. TURNO', 'OPERADOR DE MÁQUINA', 'PRODUCCIÓN 1ER TURNO', 'OPERADOR DE MÁQUINA', 30, 4),
  ('PRODUCCIÓN 1ER. TURNO (STARLITE)', 'OPERADOR DE MÁQUINA', 'PRODUCCIÓN 1ER TURNO (STARLITE)', 'OPERADOR DE MÁQUINA', 12, 0),
  ('PRODUCCIÓN 2o. TURNO', 'AUXILIAR DE SUPERVISOR', 'PRODUCCIÓN 2DO TURNO', 'AUXILIAR DE SUPERVISOR', 1, 0),
  ('PRODUCCIÓN 2o. TURNO', 'CHECK LIST', 'PRODUCCIÓN 2DO TURNO', 'CHECK LIST', 1, 0),
  ('PRODUCCIÓN 2o. TURNO', 'PREPARADOR', 'PRODUCCIÓN 2DO TURNO', 'PREPARADOR', 2, 0),
  ('PRODUCCIÓN 2o. TURNO', 'MATERIALISTA', 'PRODUCCIÓN 2DO TURNO', 'MATERIALISTA', 2, 0),
  ('PRODUCCIÓN 2o. TURNO', 'AUXILIAR DE BÁSCULA', 'PRODUCCIÓN 2DO TURNO', 'AUXILIAR DE BÁSCULA', 1, 0),
  ('PRODUCCIÓN 2o. TURNO', 'CAPTURISTA RPS', 'PRODUCCIÓN 2DO TURNO', 'CAPTURISTA RPS', 1, 0),
  ('PRODUCCIÓN 2o. TURNO', 'OPERADOR DE MÁQUINA', 'PRODUCCIÓN 2DO TURNO', 'OPERADOR DE MÁQUINA', 30, 4),
  ('PRODUCCIÓN 2o. TURNO (STARLITE)', 'OPERADOR DE MÁQUINA', 'PRODUCCIÓN 2DO TURNO (STARLITE)', 'OPERADOR DE MÁQUINA', 5, 0),
  ('PRODUCCIÓN 3ER. TURNO', 'AUXILIAR DE SUPERVISOR', 'PRODUCCIÓN 3ER TURNO', 'AUXILIAR DE SUPERVISOR', 1, 0),
  ('PRODUCCIÓN 3ER. TURNO', 'CHECK LIST', 'PRODUCCIÓN 3ER TURNO', 'CHECK LIST', 1, 0),
  ('PRODUCCIÓN 3ER. TURNO', 'PREPARADOR', 'PRODUCCIÓN 3ER TURNO', 'PREPARADOR', 2, 0),
  ('PRODUCCIÓN 3ER. TURNO', 'MATERIALISTA', 'PRODUCCIÓN 3ER TURNO', 'MATERIALISTA', 2, 0),
  ('PRODUCCIÓN 3ER. TURNO', 'AUXILIAR DE BÁSCULA', 'PRODUCCIÓN 3ER TURNO', 'AUXILIAR DE BÁSCULA', 1, 0),
  ('PRODUCCIÓN 3ER. TURNO', 'OPERADOR DE MÁQUINA', 'PRODUCCIÓN 3ER TURNO', 'OPERADOR DE MÁQUINA', 30, 3),
  ('PRODUCCIÓN 4o. TURNO', 'AUXILIAR DE SUPERVISOR', 'PRODUCCIÓN 4TO TURNO', 'AUXILIAR DE SUPERVISOR', 1, 0),
  ('PRODUCCIÓN 4o. TURNO', 'CHECK LIST', 'PRODUCCIÓN 4TO TURNO', 'CHECK LIST', 1, 0),
  ('PRODUCCIÓN 4o. TURNO', 'PREPARADOR', 'PRODUCCIÓN 4TO TURNO', 'PREPARADOR', 2, 0),
  ('PRODUCCIÓN 4o. TURNO', 'MATERIALISTA', 'PRODUCCIÓN 4TO TURNO', 'MATERIALISTA', 2, 0),
  ('PRODUCCIÓN 4o. TURNO', 'AUXILIAR DE BÁSCULA', 'PRODUCCIÓN 4TO TURNO', 'AUXILIAR DE BÁSCULA', 1, 0),
  ('PRODUCCIÓN 4o. TURNO', 'CAPTURISTA RPS', 'PRODUCCIÓN 4TO TURNO', 'CAPTURISTA RPS', 1, 0),
  ('PRODUCCIÓN 4o. TURNO', 'OPERADOR DE MÁQUINA', 'PRODUCCIÓN 4TO TURNO', 'OPERADOR DE MÁQUINA', 30, 2),
  ('PRODUCCIÓN ADMTVO', 'GERENTE DE PRODUCCION', 'PRODUCCIÓN ADMINISTRATIVO', 'GERENTE DE PRODUCCION', 1, 0),
  ('PRODUCCIÓN ADMTVO', 'JEFE DE PROCESO', 'PRODUCCIÓN ADMINISTRATIVO', 'JEFE DE PROCESO', 1, 0),
  ('PRODUCCIÓN ADMTVO', 'INGENIERO DE PROCESO', 'PRODUCCIÓN ADMINISTRATIVO', 'INGENIERO DE PROCESO', 4, 0),
  ('PRODUCCIÓN ADMTVO', 'PLANEADOR DE PRODUCCIÓN', 'PRODUCCIÓN ADMINISTRATIVO', 'PLANEADOR DE PRODUCCIÓN', 1, 0),
  ('PRODUCCIÓN ADMTVO', 'SUPERVISOR DE PRODUCCIÓN', 'PRODUCCIÓN ADMINISTRATIVO', 'SUPERVISOR DE PRODUCCIÓN', 14, 0),
  ('PRODUCCIÓN ADMTVO', 'ASISTENTE DE PRODUCCIÓN', 'PRODUCCIÓN ADMINISTRATIVO', 'ASISTENTE DE PRODUCCIÓN', 2, 0),
  ('PRODUCCIÓN MONTAJE', 'SUPERVISOR DE MONTAJE DE MOLDES', 'PRODUCCIÓN MONTAJE', 'SUPERVISOR DE MONTAJE', 1, 0),
  ('PRODUCCIÓN MONTAJE', 'MONTADOR DE MOLDES', 'PRODUCCIÓN MONTAJE', 'MONTADOR DE MOLDES', 7, 2),
  ('PROYECTOS', 'LIDER DE PROYECTOS', 'PROYECTOS', 'LIDER DE PROYECTOS', 3, 0),
  ('PROYECTOS', 'LIDER DE COTIZACIONES', 'PROYECTOS', 'LIDER DE COTIZACIONES', 1, 0),
  ('PROYECTOS', 'INGENIERO DE PROYECTOS', 'PROYECTOS', 'INGENIERO DE PROYECTOS', 3, 0),
  ('PROYECTOS', 'AUXILIAR DE PROYECTOS', 'PROYECTOS', 'AUXILIAR DE PROYECTOS', 2, 0),
  ('RECURSOS HUMANOS', 'JEFE DE RECURSOS HUMANOS', 'RECURSOS HUMANOS', 'JEFE DE RECURSOS HUMANOS', 1, 0),
  ('RECURSOS HUMANOS', 'COORDINADOR DE RECLUTAMIENTO Y SELECCIÓN', 'RECURSOS HUMANOS', 'COORDINADOR DE RECLUTAMIENTO Y SELECCIÓN', 1, 0),
  ('RECURSOS HUMANOS', 'ANALISTA DE SEGURIDAD E HIGIENE', 'RECURSOS HUMANOS', 'ANALISTA DE SEGURIDAD E HIGIENE', 1, 0),
  ('RECURSOS HUMANOS', 'ANALISTA DE CAPACITACIÓN', 'RECURSOS HUMANOS', 'ANALISTA DE CAPACITACIÓN', 1, 0),
  ('RECURSOS HUMANOS', 'ANALISTA DE RECLUTAMIENTO Y SELECCIÓN', 'RECURSOS HUMANOS', 'ANALISTA DE RECLUTAMIENTO Y SELECCIÓN', 2, 0),
  ('RECURSOS HUMANOS', 'ANALISTA DE RECURSOS HUMANOS', 'RECURSOS HUMANOS', 'ANALISTA DE RECURSOS HUMANOS', 1, 0),
  ('RECURSOS HUMANOS', 'ASISTENTE DE RECURSOS HUMANOS', 'RECURSOS HUMANOS', 'ASISTENTE DE RECURSOS HUMANOS', 1, 0),
  ('RECURSOS HUMANOS', 'AUXILIAR DE LIMPIEZA', 'RECURSOS HUMANOS', 'AUXILIAR DE LIMPIEZA', 4, 0),
  ('SGI', 'COORDINADOR DE SGI', 'SGI', 'COORDINADOR DEL SGI', 1, 0),
  ('SGI', 'AUXILIAR DEL SGI', 'SGI', 'AUXILIAR DEL SGI', 1, 0),
  ('SISTEMAS', 'COORDINADOR DE RPS', 'SISTEMAS', 'COORDINADOR DE RPS', 1, 0),
  ('SISTEMAS', 'AUXILIAR PROGRAMADOR', 'SISTEMAS', 'AUXILIAR PROGRAMADOR', 1, 0),
  ('VENTAS', 'GERENCIA COMERCIAL', 'VENTAS', 'GERENCIA COMERCIAL', 1, 0)
;

INSERT INTO public.plantilla_autorizada (area_id, puesto, autorizados, respaldo)
SELECT DISTINCT ON (a.id, public.clave_puesto_base(r.puesto)) a.id, r.puesto, r.autorizados, r.respaldo
FROM rys_plantilla r
JOIN public.areas a ON public.clave_catalogo(a.name) = public.clave_catalogo(r.area)
WHERE EXISTS (SELECT 1 FROM public.positions p WHERE p.department_id = a.department_id AND public.clave_puesto_base(p.name) = public.clave_puesto_base(r.puesto))
ON CONFLICT DO NOTHING;

-- Renglones de rys que siguen sin entrar (debería quedar vacío).
SELECT r.seccion_rys, r.puesto_rys, r.area AS area_cp, r.puesto AS puesto_cp, r.autorizados, r.respaldo,
  CASE WHEN NOT EXISTS (SELECT 1 FROM public.areas a WHERE public.clave_catalogo(a.name) = public.clave_catalogo(r.area))
    THEN 'No existe el área en cp' ELSE 'No existe el puesto en el departamento de esa área' END AS motivo
FROM rys_plantilla r
WHERE NOT EXISTS (
  SELECT 1 FROM public.areas a
  JOIN public.positions p ON p.department_id = a.department_id AND public.clave_puesto_base(p.name) = public.clave_puesto_base(r.puesto)
  WHERE public.clave_catalogo(a.name) = public.clave_catalogo(r.area)
)
ORDER BY r.area, r.puesto;
