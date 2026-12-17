-- Lockers ocupados que quedaron sin zona (su corte era unisex) y cuyo número ya se registró libre en
-- la zona de su empleado (p. ej. Juana con el 9 sin zona y un 9 libre en Producción Mujeres): son el
-- mismo locker. El empleado pasa al registrado en su zona y el que no tenía zona se borra.
-- Zona del empleado: la misma regla que lib/lockers-zonas.ts (departamento y género en Plantilla).
-- En un solo bloque DO $$ (sin TEMP TABLE) para que corra atómico en Supabase SQL Editor.

DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    WITH candidatos AS (
      SELECT
        viejo.id AS viejo_id,
        libre.id AS libre_id,
        viejo.employee_id,
        count(*) OVER (PARTITION BY libre.id) AS total_en_libre
      FROM public.lockers viejo
      JOIN public.employees e ON e.id = viejo.employee_id
      JOIN public.lockers libre
        ON libre.numero = viejo.numero
       AND libre.employee_id IS NULL
       AND libre.zona = CASE upper(translate(btrim(coalesce(e.departamento, '')), 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou'))
            WHEN 'PRODUCCION'       THEN CASE e.genero WHEN 'Hombre' THEN 'Producción Hombres' WHEN 'Mujer' THEN 'Producción Mujeres' END
            WHEN 'MANTENIMIENTO'    THEN CASE e.genero WHEN 'Hombre' THEN 'Producción Hombres' WHEN 'Mujer' THEN 'Producción Mujeres' END
            WHEN 'CALIDAD'          THEN 'Calidad'
            WHEN 'ALMACEN'          THEN 'Almacén'
            WHEN 'TALLER DE MOLDES' THEN 'Taller de moldes'
          END
      WHERE viejo.zona IS NULL
    )
    SELECT viejo_id, libre_id, employee_id
    FROM candidatos
    WHERE total_en_libre = 1
  LOOP
    -- Primero borra el viejo (libera UNIQUE(employee_id)) y luego ocupa el de su zona.
    DELETE FROM public.lockers WHERE id = r.viejo_id;

    UPDATE public.lockers
    SET employee_id = r.employee_id, updated_at = NOW()
    WHERE id = r.libre_id;
  END LOOP;
END $$;
