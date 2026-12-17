-- Lockers ocupados que quedaron sin zona (su corte era unisex) y cuyo número ya se registró libre en
-- la zona de su empleado (p. ej. Juana con el 9 sin zona y un 9 libre en Producción Mujeres): son el
-- mismo locker. Se borra el registro libre y el ocupado toma esa zona, así el empleado no se mueve.
-- Zona del empleado: la misma regla que lib/lockers-zonas.ts (departamento y género en Plantilla).
-- Sin tablas temporales: el editor de Supabase no las conserva entre instrucciones.

-- 1. Borra el locker libre que duplica a uno ocupado sin zona (solo si hay uno solo así; si dos
--    personas sin zona caen en el mismo número, se revisan a mano).
DELETE FROM public.lockers libre
WHERE libre.employee_id IS NULL
  AND libre.zona IS NOT NULL
  AND 1 = (
    SELECT count(*)
    FROM public.lockers viejo
    JOIN public.employees e ON e.id = viejo.employee_id
    WHERE viejo.zona IS NULL
      AND viejo.numero = libre.numero
      AND libre.zona = CASE upper(translate(btrim(coalesce(e.departamento, '')), 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou'))
        WHEN 'PRODUCCION'       THEN CASE e.genero WHEN 'Hombre' THEN 'Producción Hombres' WHEN 'Mujer' THEN 'Producción Mujeres' END
        WHEN 'MANTENIMIENTO'    THEN CASE e.genero WHEN 'Hombre' THEN 'Producción Hombres' WHEN 'Mujer' THEN 'Producción Mujeres' END
        WHEN 'CALIDAD'          THEN 'Calidad'
        WHEN 'ALMACEN'          THEN 'Almacén'
        WHEN 'TALLER DE MOLDES' THEN 'Taller de moldes'
      END
  );

-- 2. Los ocupados sin zona toman la de su empleado si ese número quedó libre en la zona (y no chocan
--    entre ellos). Los que aún choquen siguen sin zona para revisarlos a mano.
WITH candidatos AS (
  SELECT
    l.id,
    l.numero,
    CASE upper(translate(btrim(coalesce(e.departamento, '')), 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou'))
      WHEN 'PRODUCCION'       THEN CASE e.genero WHEN 'Hombre' THEN 'Producción Hombres' WHEN 'Mujer' THEN 'Producción Mujeres' END
      WHEN 'MANTENIMIENTO'    THEN CASE e.genero WHEN 'Hombre' THEN 'Producción Hombres' WHEN 'Mujer' THEN 'Producción Mujeres' END
      WHEN 'CALIDAD'          THEN 'Calidad'
      WHEN 'ALMACEN'          THEN 'Almacén'
      WHEN 'TALLER DE MOLDES' THEN 'Taller de moldes'
    END AS zona
  FROM public.lockers l
  JOIN public.employees e ON e.id = l.employee_id
  WHERE l.zona IS NULL
),
sin_choque AS (
  SELECT c.id, c.zona, count(*) OVER (PARTITION BY c.zona, c.numero) AS iguales
  FROM candidatos c
  WHERE c.zona IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.lockers o WHERE o.zona = c.zona AND o.numero = c.numero)
)
UPDATE public.lockers l
SET zona = sin_choque.zona, updated_at = NOW()
FROM sin_choque
WHERE sin_choque.id = l.id
  AND sin_choque.iguales = 1;
