-- Permite al rol auxiliar (además de dev, admin y ehs) ver y operar
-- Lockers y Uniformes, sin otorgarle acceso a Safe Walk ni Salud Ocupacional.

CREATE OR REPLACE FUNCTION public.puede_gestionar_lockers()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.get_my_role() IN ('dev', 'admin', 'ehs', 'auxiliar');
$$;

REVOKE ALL ON FUNCTION public.puede_gestionar_lockers() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.puede_gestionar_lockers() TO authenticated;

-- lockers
DROP POLICY IF EXISTS lockers_select ON public.lockers;
CREATE POLICY lockers_select ON public.lockers
  FOR SELECT TO authenticated USING (public.puede_gestionar_lockers());
DROP POLICY IF EXISTS lockers_insert ON public.lockers;
CREATE POLICY lockers_insert ON public.lockers
  FOR INSERT TO authenticated WITH CHECK (public.puede_gestionar_lockers());
DROP POLICY IF EXISTS lockers_update ON public.lockers;
CREATE POLICY lockers_update ON public.lockers
  FOR UPDATE TO authenticated
  USING (public.puede_gestionar_lockers())
  WITH CHECK (public.puede_gestionar_lockers());
DROP POLICY IF EXISTS lockers_delete ON public.lockers;
CREATE POLICY lockers_delete ON public.lockers
  FOR DELETE TO authenticated USING (public.puede_gestionar_lockers());

-- employee_uniform_sizes
DROP POLICY IF EXISTS uniform_sizes_select ON public.employee_uniform_sizes;
CREATE POLICY uniform_sizes_select ON public.employee_uniform_sizes
  FOR SELECT TO authenticated USING (public.puede_gestionar_lockers());
DROP POLICY IF EXISTS uniform_sizes_insert ON public.employee_uniform_sizes;
CREATE POLICY uniform_sizes_insert ON public.employee_uniform_sizes
  FOR INSERT TO authenticated WITH CHECK (public.puede_gestionar_lockers());
DROP POLICY IF EXISTS uniform_sizes_update ON public.employee_uniform_sizes;
CREATE POLICY uniform_sizes_update ON public.employee_uniform_sizes
  FOR UPDATE TO authenticated
  USING (public.puede_gestionar_lockers())
  WITH CHECK (public.puede_gestionar_lockers());
DROP POLICY IF EXISTS uniform_sizes_delete ON public.employee_uniform_sizes;
CREATE POLICY uniform_sizes_delete ON public.employee_uniform_sizes
  FOR DELETE TO authenticated USING (public.puede_gestionar_lockers());

-- uniform_stock
DROP POLICY IF EXISTS uniform_stock_select ON public.uniform_stock;
CREATE POLICY uniform_stock_select ON public.uniform_stock
  FOR SELECT TO authenticated USING (public.puede_gestionar_lockers());
DROP POLICY IF EXISTS uniform_stock_insert ON public.uniform_stock;
CREATE POLICY uniform_stock_insert ON public.uniform_stock
  FOR INSERT TO authenticated WITH CHECK (public.puede_gestionar_lockers());
DROP POLICY IF EXISTS uniform_stock_update ON public.uniform_stock;
CREATE POLICY uniform_stock_update ON public.uniform_stock
  FOR UPDATE TO authenticated
  USING (public.puede_gestionar_lockers())
  WITH CHECK (public.puede_gestionar_lockers());
DROP POLICY IF EXISTS uniform_stock_delete ON public.uniform_stock;
CREATE POLICY uniform_stock_delete ON public.uniform_stock
  FOR DELETE TO authenticated USING (public.puede_gestionar_lockers());

-- uniform_deliveries
DROP POLICY IF EXISTS uniform_deliveries_select ON public.uniform_deliveries;
CREATE POLICY uniform_deliveries_select ON public.uniform_deliveries
  FOR SELECT TO authenticated USING (public.puede_gestionar_lockers());
DROP POLICY IF EXISTS uniform_deliveries_insert ON public.uniform_deliveries;
CREATE POLICY uniform_deliveries_insert ON public.uniform_deliveries
  FOR INSERT TO authenticated WITH CHECK (public.puede_gestionar_lockers());
DROP POLICY IF EXISTS uniform_deliveries_delete ON public.uniform_deliveries;
CREATE POLICY uniform_deliveries_delete ON public.uniform_deliveries
  FOR DELETE TO authenticated USING (public.puede_gestionar_lockers());

-- uniform_department_rules
DROP POLICY IF EXISTS uniform_department_rules_select ON public.uniform_department_rules;
CREATE POLICY uniform_department_rules_select ON public.uniform_department_rules
  FOR SELECT TO authenticated USING (public.puede_gestionar_lockers());
DROP POLICY IF EXISTS uniform_department_rules_insert ON public.uniform_department_rules;
CREATE POLICY uniform_department_rules_insert ON public.uniform_department_rules
  FOR INSERT TO authenticated WITH CHECK (public.puede_gestionar_lockers());
DROP POLICY IF EXISTS uniform_department_rules_update ON public.uniform_department_rules;
CREATE POLICY uniform_department_rules_update ON public.uniform_department_rules
  FOR UPDATE TO authenticated
  USING (public.puede_gestionar_lockers())
  WITH CHECK (public.puede_gestionar_lockers());
DROP POLICY IF EXISTS uniform_department_rules_delete ON public.uniform_department_rules;
CREATE POLICY uniform_department_rules_delete ON public.uniform_department_rules
  FOR DELETE TO authenticated USING (public.puede_gestionar_lockers());

-- RPC deliver_uniform_item (actualiza permiso a puede_gestionar_lockers)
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
  v_emp        RECORD;
  v_stock      RECORD;
  v_next       INTEGER;
  v_motivo     TEXT;
  v_inventario TEXT;
  v_tipo       TEXT;
  v_color      TEXT;
  v_genero     TEXT;
BEGIN
  IF NOT public.puede_gestionar_lockers() THEN
    RAISE EXCEPTION 'Sin permiso para registrar entregas de uniformes.';
  END IF;

  IF p_cantidad IS NULL OR p_cantidad <= 0 THEN
    RAISE EXCEPTION 'La cantidad a entregar debe ser mayor a 0.';
  END IF;

  v_motivo := lower(btrim(coalesce(p_motivo, 'renovacion')));
  IF v_motivo NOT IN ('ingreso', 'renovacion', 'desgaste', 'venta') THEN
    RAISE EXCEPTION 'Motivo de entrega inválido: %.', p_motivo;
  END IF;

  v_inventario := CASE
    WHEN v_motivo = 'ingreso'    THEN 'ingreso'
    WHEN v_motivo = 'renovacion' THEN 'renovacion'
    ELSE 'venta_desgaste'
  END;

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
  WHERE inventario             = v_inventario
    AND lower(btrim(articulo)) = lower(btrim(p_articulo))
    AND lower(btrim(tipo))     = lower(v_tipo)
    AND lower(btrim(color))    = lower(v_color)
    AND lower(btrim(genero))   = lower(v_genero)
    AND lower(btrim(talla))    = lower(btrim(p_talla))
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No hay stock registrado en el inventario de % para % % % % talla %.',
      v_inventario, btrim(p_articulo), v_tipo, v_color, v_genero, upper(btrim(p_talla));
  END IF;

  IF v_stock.cantidad < p_cantidad THEN
    RAISE EXCEPTION 'Sin existencia suficiente en ese inventario (disponibles: %).', v_stock.cantidad;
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

-- RPC cancel_uniform_delivery (actualiza permiso a puede_gestionar_lockers)
CREATE OR REPLACE FUNCTION public.cancel_uniform_delivery(p_delivery_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_del RECORD;
BEGIN
  IF NOT public.puede_gestionar_lockers() THEN
    RAISE EXCEPTION 'Sin permiso para anular entregas de uniformes.';
  END IF;

  SELECT id, stock_id, articulo, talla, cantidad INTO v_del
  FROM public.uniform_deliveries
  WHERE id = p_delivery_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Entrega no encontrada.';
  END IF;

  IF v_del.stock_id IS NOT NULL THEN
    UPDATE public.uniform_stock
    SET cantidad = cantidad + v_del.cantidad, updated_at = NOW(), updated_by = auth.uid()
    WHERE id = v_del.stock_id;
  ELSE
    UPDATE public.uniform_stock
    SET cantidad = cantidad + v_del.cantidad, updated_at = NOW(), updated_by = auth.uid()
    WHERE lower(btrim(articulo)) = lower(btrim(v_del.articulo))
      AND lower(btrim(talla))    = lower(btrim(v_del.talla));
  END IF;

  DELETE FROM public.uniform_deliveries WHERE id = v_del.id;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_uniform_delivery(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_uniform_delivery(UUID) TO authenticated;
