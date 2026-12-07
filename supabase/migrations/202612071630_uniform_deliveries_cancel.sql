-- Anula una entrega de uniforme y devuelve las piezas al stock de forma atómica.

CREATE OR REPLACE FUNCTION public.cancel_uniform_delivery(p_delivery_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_del RECORD;
BEGIN
  IF NOT public.puede_gestionar_seguridad() THEN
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
