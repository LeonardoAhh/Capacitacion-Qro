-- Firma SVG del colaborador al recibir uniforme (mismo formato que desempeno_firmas).

ALTER TABLE public.uniform_deliveries
  ADD COLUMN IF NOT EXISTS firma TEXT
    CHECK (firma IS NULL OR (char_length(firma) <= 100000 AND firma LIKE '<svg%'));

DROP FUNCTION IF EXISTS public.deliver_uniform_item(UUID, TEXT, TEXT, INTEGER, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.deliver_uniform_item(
  p_employee_id UUID,
  p_articulo    TEXT,
  p_talla       TEXT,
  p_cantidad    INTEGER DEFAULT 1,
  p_motivo      TEXT DEFAULT 'renovacion',
  p_ciclo       TEXT DEFAULT NULL,
  p_firma       TEXT DEFAULT NULL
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

  IF p_firma IS NOT NULL AND (char_length(p_firma) > 100000 OR p_firma NOT LIKE '<svg%') THEN
    RAISE EXCEPTION 'Formato de firma inválido.';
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
    stock_id, articulo, talla, cantidad, motivo, ciclo, firma, delivered_by
  )
  VALUES (
    v_emp.id, v_emp.numero, v_emp.nombre,
    v_stock.id, v_stock.articulo, v_stock.talla, p_cantidad,
    v_motivo, CASE WHEN v_motivo = 'venta' THEN NULL ELSE p_ciclo END,
    p_firma, auth.uid()
  );

  RETURN v_next;
END;
$$;

REVOKE ALL ON FUNCTION public.deliver_uniform_item(UUID, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.deliver_uniform_item(UUID, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT) TO authenticated;
