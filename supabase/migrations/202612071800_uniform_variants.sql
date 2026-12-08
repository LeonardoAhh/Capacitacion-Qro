-- Variantes de uniforme (tipo, color, género) y reglas de playera por departamento.

ALTER TABLE public.uniform_stock
  ADD COLUMN IF NOT EXISTS tipo   TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS color  TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS genero TEXT NOT NULL DEFAULT 'Unisex'
    CHECK (genero IN ('Hombre', 'Mujer', 'Unisex'));

DROP INDEX IF EXISTS public.uniform_stock_articulo_talla_uidx;
CREATE UNIQUE INDEX IF NOT EXISTS uniform_stock_sku_uidx
  ON public.uniform_stock (
    lower(btrim(articulo)),
    lower(btrim(tipo)),
    lower(btrim(color)),
    lower(btrim(genero)),
    lower(btrim(talla))
  );

ALTER TABLE public.employee_uniform_sizes
  ADD COLUMN IF NOT EXISTS genero TEXT
    CHECK (genero IS NULL OR genero IN ('Hombre', 'Mujer'));

ALTER TABLE public.uniform_deliveries
  ADD COLUMN IF NOT EXISTS tipo   TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS color  TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS genero TEXT NOT NULL DEFAULT 'Unisex';

CREATE TABLE IF NOT EXISTS public.uniform_department_rules (
  departamento_key TEXT PRIMARY KEY,
  tipo_playera     TEXT NOT NULL CHECK (tipo_playera IN ('Polo', 'Cuello redondo')),
  color_playera    TEXT NOT NULL CHECK (char_length(btrim(color_playera)) > 0),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.uniform_department_rules ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.uniform_department_rules TO authenticated;

DROP POLICY IF EXISTS uniform_department_rules_read   ON public.uniform_department_rules;
DROP POLICY IF EXISTS uniform_department_rules_insert ON public.uniform_department_rules;
DROP POLICY IF EXISTS uniform_department_rules_update ON public.uniform_department_rules;
DROP POLICY IF EXISTS uniform_department_rules_delete ON public.uniform_department_rules;

CREATE POLICY uniform_department_rules_read ON public.uniform_department_rules
  FOR SELECT TO authenticated USING (public.puede_gestionar_seguridad());
CREATE POLICY uniform_department_rules_insert ON public.uniform_department_rules
  FOR INSERT TO authenticated WITH CHECK (public.puede_gestionar_seguridad());
CREATE POLICY uniform_department_rules_update ON public.uniform_department_rules
  FOR UPDATE TO authenticated
  USING (public.puede_gestionar_seguridad())
  WITH CHECK (public.puede_gestionar_seguridad());
CREATE POLICY uniform_department_rules_delete ON public.uniform_department_rules
  FOR DELETE TO authenticated USING (public.puede_gestionar_seguridad());

INSERT INTO public.uniform_department_rules (departamento_key, tipo_playera, color_playera)
VALUES
  ('DEFAULT',          'Polo',           'Azul rey'),
  ('CALIDAD',          'Cuello redondo', 'Blanco'),
  ('PRODUCCION',       'Cuello redondo', 'Azul rey'),
  ('ALMACEN',          'Cuello redondo', 'Amarillo'),
  ('MANTENIMIENTO',    'Polo',           'Azul oscuro'),
  ('TALLER DE MOLDES', 'Polo',           'Negro'),
  ('PROYECTOS',        'Polo',           'Azul rey')
ON CONFLICT (departamento_key) DO UPDATE
  SET tipo_playera = EXCLUDED.tipo_playera,
      color_playera = EXCLUDED.color_playera,
      updated_at = NOW();

DROP FUNCTION IF EXISTS public.deliver_uniform_item(UUID, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.deliver_uniform_item(
  p_employee_id UUID,
  p_articulo    TEXT,
  p_talla       TEXT,
  p_cantidad    INTEGER DEFAULT 1,
  p_motivo      TEXT DEFAULT 'renovacion',
  p_ciclo       TEXT DEFAULT NULL,
  p_firma       TEXT DEFAULT NULL,
  p_tipo        TEXT DEFAULT '',
  p_color       TEXT DEFAULT '',
  p_genero      TEXT DEFAULT 'Unisex'
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_emp    RECORD;
  v_stock  RECORD;
  v_next   INTEGER;
  v_motivo TEXT;
  v_tipo   TEXT;
  v_color  TEXT;
  v_genero TEXT;
BEGIN
  IF NOT public.puede_gestionar_seguridad() THEN
    RAISE EXCEPTION 'Sin permiso para registrar entregas de uniformes.';
  END IF;

  IF p_cantidad IS NULL OR p_cantidad <= 0 THEN
    RAISE EXCEPTION 'La cantidad a entregar debe ser mayor a 0.';
  END IF;

  v_motivo := lower(btrim(coalesce(p_motivo, 'renovacion')));
  IF v_motivo NOT IN ('ingreso', 'renovacion', 'desgaste', 'venta') THEN
    RAISE EXCEPTION 'Motivo de entrega inválido: %.', p_motivo;
  END IF;

  IF p_firma IS NOT NULL AND (char_length(p_firma) > 100000 OR p_firma NOT LIKE '<svg%') THEN
    RAISE EXCEPTION 'Formato de firma inválido.';
  END IF;

  v_tipo   := btrim(coalesce(p_tipo, ''));
  v_color  := btrim(coalesce(p_color, ''));
  v_genero := btrim(coalesce(p_genero, 'Unisex'));

  SELECT id, numero, nombre INTO v_emp
  FROM public.employees
  WHERE id = p_employee_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Empleado no encontrado.';
  END IF;

  SELECT id, articulo, tipo, color, genero, talla, cantidad INTO v_stock
  FROM public.uniform_stock
  WHERE lower(btrim(articulo)) = lower(btrim(p_articulo))
    AND lower(btrim(tipo))     = lower(v_tipo)
    AND lower(btrim(color))    = lower(v_color)
    AND lower(btrim(genero))   = lower(v_genero)
    AND lower(btrim(talla))    = lower(btrim(p_talla))
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No hay stock registrado para % % % % talla %.',
      btrim(p_articulo), v_tipo, v_color, v_genero, upper(btrim(p_talla));
  END IF;

  IF v_stock.cantidad < p_cantidad THEN
    RAISE EXCEPTION 'Sin existencia suficiente (disponibles: %).', v_stock.cantidad;
  END IF;

  v_next := v_stock.cantidad - p_cantidad;

  UPDATE public.uniform_stock
  SET cantidad = v_next, updated_at = NOW(), updated_by = auth.uid()
  WHERE id = v_stock.id;

  INSERT INTO public.uniform_deliveries (
    employee_id, employee_numero, employee_nombre,
    stock_id, articulo, tipo, color, genero, talla, cantidad, motivo, ciclo, firma, delivered_by
  )
  VALUES (
    v_emp.id, v_emp.numero, v_emp.nombre,
    v_stock.id, v_stock.articulo, v_stock.tipo, v_stock.color, v_stock.genero, v_stock.talla,
    p_cantidad, v_motivo,
    CASE WHEN v_motivo = 'venta' THEN NULL ELSE p_ciclo END,
    p_firma, auth.uid()
  );

  RETURN v_next;
END;
$$;

REVOKE ALL ON FUNCTION public.deliver_uniform_item(UUID, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.deliver_uniform_item(UUID, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;
