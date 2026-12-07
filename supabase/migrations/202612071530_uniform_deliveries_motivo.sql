-- Motivo y ciclo en entregas de uniformes:
-- ingreso (30 días), renovacion (aniversario), desgaste (descuenta del cupo), venta (no descuenta cupo).

ALTER TABLE public.uniform_deliveries
  ADD COLUMN IF NOT EXISTS motivo TEXT NOT NULL DEFAULT 'renovacion'
    CHECK (motivo IN ('ingreso', 'renovacion', 'desgaste', 'venta')),
  ADD COLUMN IF NOT EXISTS ciclo TEXT;

CREATE INDEX IF NOT EXISTS uniform_deliveries_emp_ciclo_idx
  ON public.uniform_deliveries(employee_id, ciclo);

DROP FUNCTION IF EXISTS public.deliver_uniform_item(UUID, TEXT, TEXT, INTEGER);

CREATE OR REPLACE FUNCTION public.deliver_uniform_item(
  p_employee_id UUID,
  p_articulo    TEXT,
  p_talla       TEXT,
  p_cantidad    INTEGER DEFAULT 1,
  p_motivo      TEXT DEFAULT 'renovacion',
  p_ciclo       TEXT DEFAULT NULL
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

  SELECT id, numero, nombre INTO v_emp
  FROM public.employees
  WHERE id = p_employee_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Empleado no encontrado.';
  END IF;

  SELECT id, articulo, talla, cantidad INTO v_stock
  FROM public.uniform_stock
  WHERE lower(btrim(articulo)) = lower(btrim(p_articulo))
    AND lower(btrim(talla))    = lower(btrim(p_talla))
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No hay stock registrado para % talla %.', btrim(p_articulo), upper(btrim(p_talla));
  END IF;

  IF v_stock.cantidad < p_cantidad THEN
    RAISE EXCEPTION 'Sin existencia suficiente de % talla % (disponibles: %).', v_stock.articulo, v_stock.talla, v_stock.cantidad;
  END IF;

  v_next := v_stock.cantidad - p_cantidad;

  UPDATE public.uniform_stock
  SET cantidad = v_next, updated_at = NOW(), updated_by = auth.uid()
  WHERE id = v_stock.id;

  INSERT INTO public.uniform_deliveries (
    employee_id, employee_numero, employee_nombre,
    stock_id, articulo, talla, cantidad, motivo, ciclo, delivered_by
  )
  VALUES (
    v_emp.id, v_emp.numero, v_emp.nombre,
    v_stock.id, v_stock.articulo, v_stock.talla, p_cantidad,
    v_motivo, CASE WHEN v_motivo = 'venta' THEN NULL ELSE p_ciclo END,
    auth.uid()
  );

  RETURN v_next;
END;
$$;

REVOKE ALL ON FUNCTION public.deliver_uniform_item(UUID, TEXT, TEXT, INTEGER, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.deliver_uniform_item(UUID, TEXT, TEXT, INTEGER, TEXT, TEXT) TO authenticated;
