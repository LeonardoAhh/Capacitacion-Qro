-- ============================================================
-- Quita la carga masiva temporal de rutas (asignar_rutas_empleados): RH ya cargó las rutas y desde
-- ahora se capturan en la ficha de cada empleado en Plantilla. Se puede volver a correr.
-- ============================================================
DROP FUNCTION IF EXISTS public.asignar_rutas_empleados(jsonb);
