-- Historial de entregas de uniformes y descuento atómico de stock (Seguridad e Higiene).

CREATE TABLE IF NOT EXISTS public.uniform_deliveries (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id     UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  employee_numero TEXT,
  employee_nombre TEXT NOT NULL,
  stock_id        UUID REFERENCES public.uniform_stock(id) ON DELETE SET NULL,
  articulo        TEXT NOT NULL,
  talla           TEXT NOT NULL,
  cantidad        INTEGER NOT NULL DEFAULT 1 CHECK (cantidad > 0),
  delivered_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  delivered_by    UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS uniform_deliveries_date_idx ON public.uniform_deliveries(delivered_at DESC);
CREATE INDEX IF NOT EXISTS uniform_deliveries_emp_idx  ON public.uniform_deliveries(employee_id);

ALTER TABLE public.uniform_deliveries ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON public.uniform_deliveries TO authenticated;

DROP POLICY IF EXISTS uniform_deliveries_read   ON public.uniform_deliveries;
DROP POLICY IF EXISTS uniform_deliveries_insert ON public.uniform_deliveries;
DROP POLICY IF EXISTS uniform_deliveries_delete ON public.uniform_deliveries;

CREATE POLICY uniform_deliveries_read ON public.uniform_deliveries
  FOR SELECT TO authenticated USING (public.puede_gestionar_seguridad());
CREATE POLICY uniform_deliveries_insert ON public.uniform_deliveries
  FOR INSERT TO authenticated WITH CHECK (public.puede_gestionar_seguridad());
CREATE POLICY uniform_deliveries_delete ON public.uniform_deliveries
  FOR DELETE TO authenticated USING (public.puede_gestionar_seguridad());

CREATE OR REPLACE FUNCTION public.deliver_uniform_item(
  p_employee_id UUID,
  p_articulo    TEXT,
  p_talla       TEXT,
  p_cantidad    INTEGER DEFAULT 1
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
BEGIN
  IF NOT public.puede_gestionar_seguridad() THEN
    RAISE EXCEPTION 'Sin permiso para registrar entregas de uniformes.';
  END IF;

  IF p_cantidad IS NULL OR p_cantidad <= 0 THEN
    RAISE EXCEPTION 'La cantidad a entregar debe ser mayor a 0.';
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
    stock_id, articulo, talla, cantidad, delivered_by
  )
  VALUES (
    v_emp.id, v_emp.numero, v_emp.nombre,
    v_stock.id, v_stock.articulo, v_stock.talla, p_cantidad, auth.uid()
  );

  RETURN v_next;
END;
$$;

REVOKE ALL ON FUNCTION public.deliver_uniform_item(UUID, TEXT, TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.deliver_uniform_item(UUID, TEXT, TEXT, INTEGER) TO authenticated;
