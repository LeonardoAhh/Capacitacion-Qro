-- ============================================================
-- Indicadores del reclutador (Reclutamiento), traídos de rys.
--
--   reclutadores           Catálogo: nombre, nombre corto y si cuenta en los indicadores.
--   employees              + reclutador_id (quién lo reclutó)
--   nuevo_ingreso          + reclutador_id (se captura en el alta y pasa a Plantilla)
--   bajas                  Copia del empleado al darlo de baja: ingreso, baja, motivo y reclutador.
--   metas_reclutamiento    Metas desde un mes: contrataciones al mes por reclutador y a la semana.
--   dar_de_baja_empleado() Guarda la baja y borra al empleado en una sola operación.
--
-- Leer: reclutadores, cualquier sesión (la ficha del empleado los lista); bajas y metas,
-- Reclutamiento. Escribir el catálogo y las metas: solo dev (por SQL mientras no haya pantalla).
-- Corre después de 202612091200_reportes_diarios.sql. Se puede volver a correr.
-- ============================================================
BEGIN;

-- Rol real (get_my_role() iguala admin y analista a dev).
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

CREATE TABLE IF NOT EXISTS public.reclutadores (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre       text NOT NULL UNIQUE CHECK (length(btrim(nombre)) > 0),
  nombre_corto text NOT NULL CHECK (length(btrim(nombre_corto)) > 0),
  en_metricas  boolean NOT NULL DEFAULT true,
  activo       boolean NOT NULL DEFAULT true
);

ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS reclutador_id uuid REFERENCES public.reclutadores(id) ON DELETE SET NULL;
ALTER TABLE public.nuevo_ingreso ADD COLUMN IF NOT EXISTS reclutador_id uuid REFERENCES public.reclutadores(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.bajas (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero         text,
  nombre         text NOT NULL,
  departamento   text,
  area           text,
  puesto         text,
  turno          text,
  fecha_ingreso  date,
  fecha_baja     date NOT NULL,
  motivo         text,
  reclutador_id  uuid REFERENCES public.reclutadores(id) ON DELETE SET NULL,
  registrada_por uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bajas_fecha_ingreso_idx ON public.bajas (fecha_ingreso);

CREATE TABLE IF NOT EXISTS public.metas_reclutamiento (
  -- Primer día del mes desde el que rige.
  desde        date PRIMARY KEY CHECK (extract(day FROM desde) = 1),
  meta_mensual integer NOT NULL CHECK (meta_mensual >= 0),
  meta_semanal integer CHECK (meta_semanal >= 0)
);

ALTER TABLE public.reclutadores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bajas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.metas_reclutamiento ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reclutadores, public.bajas, public.metas_reclutamiento FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reclutadores TO authenticated;
GRANT SELECT, INSERT ON public.bajas TO authenticated;
GRANT SELECT ON public.metas_reclutamiento TO authenticated;

DROP POLICY IF EXISTS reclutadores_select ON public.reclutadores;
CREATE POLICY reclutadores_select ON public.reclutadores FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS reclutadores_escribir ON public.reclutadores;
CREATE POLICY reclutadores_escribir ON public.reclutadores FOR ALL TO authenticated
  USING (public.mi_rol() = 'dev') WITH CHECK (public.mi_rol() = 'dev');

DROP POLICY IF EXISTS bajas_select ON public.bajas;
CREATE POLICY bajas_select ON public.bajas FOR SELECT TO authenticated USING (public.puede_usar_reclutamiento());
-- Registra la baja quien puede borrar empleados (employees_delete_dev usa get_my_role()).
DROP POLICY IF EXISTS bajas_insert ON public.bajas;
CREATE POLICY bajas_insert ON public.bajas FOR INSERT TO authenticated WITH CHECK (public.get_my_role() = 'dev');

DROP POLICY IF EXISTS metas_reclutamiento_select ON public.metas_reclutamiento;
CREATE POLICY metas_reclutamiento_select ON public.metas_reclutamiento FOR SELECT TO authenticated USING (public.puede_usar_reclutamiento());

-- ─── Baja del empleado ────────────────────────────────────────────
-- Con los permisos de quien la llama (SECURITY INVOKER): borra lo mismo que el botón Eliminar de
-- Plantilla (seguimiento de promoción y de ingreso, y el empleado) y antes guarda la baja.
CREATE OR REPLACE FUNCTION public.dar_de_baja_empleado(p_employee_id uuid, p_fecha_baja date, p_motivo text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_empleado employees;
BEGIN
  IF p_fecha_baja IS NULL THEN
    RAISE EXCEPTION 'Escribe la fecha de baja' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_empleado FROM employees WHERE id = p_employee_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'El empleado ya no está en Plantilla' USING ERRCODE = '22023';
  END IF;
  IF v_empleado.fecha_ingreso IS NOT NULL AND p_fecha_baja < v_empleado.fecha_ingreso THEN
    RAISE EXCEPTION 'La fecha de baja no puede ser anterior al ingreso' USING ERRCODE = '22023';
  END IF;

  INSERT INTO bajas (numero, nombre, departamento, area, puesto, turno, fecha_ingreso, fecha_baja, motivo, reclutador_id)
  VALUES (v_empleado.numero, v_empleado.nombre, v_empleado.departamento, v_empleado.area, v_empleado.puesto,
    v_empleado.turno, v_empleado.fecha_ingreso, p_fecha_baja, nullif(btrim(p_motivo), ''), v_empleado.reclutador_id);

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

REVOKE ALL ON FUNCTION public.dar_de_baja_empleado(uuid, date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dar_de_baja_empleado(uuid, date, text) TO authenticated;

-- ─── Metas de rys ─────────────────────────────────────────────────
INSERT INTO public.metas_reclutamiento (desde, meta_mensual, meta_semanal) VALUES
  ('2000-01-01', 13, NULL),
  ('2026-06-01', 28, 7)
ON CONFLICT (desde) DO NOTHING;

COMMIT;
