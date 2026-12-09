-- ============================================================
-- Quita la carga de rutas en bloque que se usó para copiar desde rys: la ruta, parada y clave de
-- horario de cada empleado se capturan en Plantilla. Borra aplicar_carga_rutas() y la tabla
-- rutas_cargas (fotos de cada carga para comparar altas y bajas, que ya no se muestran).
-- No toca las rutas asignadas a los empleados. Se puede volver a correr.
-- ============================================================
BEGIN;
DROP FUNCTION IF EXISTS public.aplicar_carga_rutas(jsonb, date);
DROP TABLE IF EXISTS public.rutas_cargas;
COMMIT;
