-- ============================================================
-- Eficiencia de contratación (Indicadores › Bajas), traída de rys: días que duró la persona
-- contra una meta, con tope de 100%. Verde desde eficiencia_alta, ámbar desde eficiencia_media,
-- rojo abajo. Se editan en Catálogos › Parámetros. Corre después de 202612092500.
-- Se puede volver a correr: no pisa valores ya cambiados.
-- ============================================================
INSERT INTO public.parametros_reclutamiento (clave, valor) VALUES
  ('eficiencia_meta_dias', '90'),
  ('eficiencia_alta', '80'),
  ('eficiencia_media', '30')
ON CONFLICT (clave) DO NOTHING;
