-- ============================================================
-- Motivos de baja (Reclutamiento), traídos de rys (/departure-reasons).
--
--   motivos_baja   Catálogo: tipo de baja (Renuncia, Bajas involuntarias) y sus motivos, en orden.
--                  Se mantiene en Catálogos (solo dev). No se borran: se desactivan.
--   bajas          + tipo_baja y motivo_baja_id (motivo del catálogo). La columna `motivo` que ya
--                  existía queda como el detalle libre.
--   dar_de_baja_empleado()  Pide además el motivo del catálogo; el tipo sale de él.
--
-- El catálogo inicial es el de rys (src/lib/bajaReasonCatalog.ts), en su orden. Las bajas ya
-- registradas en rys se copian con scripts/migrar-rys/motivos-baja.mjs.
-- Corre después de 202612091800_indicadores_reclutamiento.sql. Se puede volver a correr.
-- ============================================================
BEGIN;

CREATE TABLE IF NOT EXISTS public.motivos_baja (
  id     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo   text NOT NULL CHECK (length(btrim(tipo)) > 0),
  motivo text NOT NULL CHECK (length(btrim(motivo)) > 0),
  orden  integer NOT NULL DEFAULT 0,
  activo boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX IF NOT EXISTS motivos_baja_unico ON public.motivos_baja (public.clave_catalogo(tipo), public.clave_catalogo(motivo));

ALTER TABLE public.motivos_baja ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.motivos_baja FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.motivos_baja TO authenticated;
-- Leer: cualquier sesión (la baja se registra desde Plantilla). Escribir: solo dev.
DROP POLICY IF EXISTS motivos_baja_select ON public.motivos_baja;
CREATE POLICY motivos_baja_select ON public.motivos_baja FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS motivos_baja_escribir ON public.motivos_baja;
CREATE POLICY motivos_baja_escribir ON public.motivos_baja FOR ALL TO authenticated
  USING (public.mi_rol() = 'dev') WITH CHECK (public.mi_rol() = 'dev');

INSERT INTO public.motivos_baja (tipo, motivo, orden)
SELECT v.tipo, v.motivo, v.orden FROM (VALUES
  ('Renuncia', 'Mejorar ingresos', 1),
  ('Renuncia', 'Mala relación con compañeros', 2),
  ('Renuncia', 'Dificultad de adaptación', 3),
  ('Renuncia', 'Falta de desarrollo profesional', 4),
  ('Renuncia', 'Mayor tiempo para estudiar', 5),
  ('Renuncia', 'Presiones de trabajo', 6),
  ('Renuncia', 'Temas familiares', 7),
  ('Renuncia', 'Problemas de salud', 8),
  ('Renuncia', 'Mala relacion con el jefe inmediato', 9),
  ('Renuncia', 'Desacuerdo con alguna política de la empresa', 10),
  ('Renuncia', 'Falta de capacitación y motivación', 11),
  ('Renuncia', 'Matrimonio', 12),
  ('Renuncia', 'Cambio de actividad', 13),
  ('Renuncia', 'Otro', 14),
  ('Renuncia', 'Motivos personales', 15),
  ('Bajas involuntarias', 'Bajo desempeño', 16),
  ('Bajas involuntarias', 'Termino de contrato', 17),
  ('Bajas involuntarias', 'Ausentismo', 18)
) AS v(tipo, motivo, orden)
WHERE NOT EXISTS (
  SELECT 1 FROM public.motivos_baja m
  WHERE public.clave_catalogo(m.tipo) = public.clave_catalogo(v.tipo) AND public.clave_catalogo(m.motivo) = public.clave_catalogo(v.motivo)
);

ALTER TABLE public.bajas
  ADD COLUMN IF NOT EXISTS tipo_baja text,
  ADD COLUMN IF NOT EXISTS motivo_baja_id uuid REFERENCES public.motivos_baja(id) ON DELETE RESTRICT;
COMMENT ON COLUMN public.bajas.motivo IS 'Detalle libre de la baja; el motivo clasificado está en motivo_baja_id.';

-- ─── Baja del empleado, ahora con motivo del catálogo ──────────────
DROP FUNCTION IF EXISTS public.dar_de_baja_empleado(uuid, date, text);
CREATE OR REPLACE FUNCTION public.dar_de_baja_empleado(p_employee_id uuid, p_fecha_baja date, p_motivo text DEFAULT NULL, p_motivo_baja_id uuid DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_empleado employees;
  v_motivo motivos_baja;
BEGIN
  IF p_fecha_baja IS NULL THEN
    RAISE EXCEPTION 'Escribe la fecha de baja' USING ERRCODE = '22023';
  END IF;
  IF p_motivo_baja_id IS NULL THEN
    RAISE EXCEPTION 'Elige el motivo de la baja' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_motivo FROM motivos_baja WHERE id = p_motivo_baja_id AND activo;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ese motivo de baja ya no está en el catálogo' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_empleado FROM employees WHERE id = p_employee_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'El empleado ya no está en Plantilla' USING ERRCODE = '22023';
  END IF;
  IF v_empleado.fecha_ingreso IS NOT NULL AND p_fecha_baja < v_empleado.fecha_ingreso THEN
    RAISE EXCEPTION 'La fecha de baja no puede ser anterior al ingreso' USING ERRCODE = '22023';
  END IF;

  INSERT INTO bajas (numero, nombre, departamento, area, puesto, turno, fecha_ingreso, fecha_baja, motivo, reclutador_id, tipo_baja, motivo_baja_id)
  VALUES (v_empleado.numero, v_empleado.nombre, v_empleado.departamento, v_empleado.area, v_empleado.puesto,
    v_empleado.turno, v_empleado.fecha_ingreso, p_fecha_baja, nullif(btrim(p_motivo), ''), v_empleado.reclutador_id,
    v_motivo.tipo, v_motivo.id);

  IF v_empleado.numero IS NOT NULL THEN
    DELETE FROM datos_promocion WHERE numero = v_empleado.numero;
    DELETE FROM nuevo_ingreso WHERE numero = v_empleado.numero;
  END IF;
  DELETE FROM employees WHERE id = p_employee_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tu cuenta no puede eliminar empleados' USING ERRCODE = '42501';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.dar_de_baja_empleado(uuid, date, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dar_de_baja_empleado(uuid, date, text, uuid) TO authenticated;

COMMIT;
