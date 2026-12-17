-- Lockers por zona, no por departamento: Producción Hombres, Producción Mujeres (Mantenimiento
-- comparte las dos según el corte de playera), Calidad, Almacén y Taller de moldes. Cada zona
-- numera los suyos. La regla vive en lib/lockers-zonas.ts; aquí solo se pasan los existentes.

ALTER TABLE public.lockers RENAME COLUMN departamento TO zona;

DROP INDEX IF EXISTS public.lockers_departamento_numero_uidx;

-- Los ocupados toman la zona de su empleado; los demás (libres, o de alguien sin zona) quedan sin
-- zona y se les asigna una en Lockers y Uniformes.
WITH zonas AS (
  SELECT
    l.id,
    CASE upper(translate(btrim(coalesce(e.departamento, '')), 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou'))
      WHEN 'PRODUCCION'       THEN CASE s.genero WHEN 'Hombre' THEN 'Producción Hombres' WHEN 'Mujer' THEN 'Producción Mujeres' END
      WHEN 'MANTENIMIENTO'    THEN CASE s.genero WHEN 'Hombre' THEN 'Producción Hombres' WHEN 'Mujer' THEN 'Producción Mujeres' END
      WHEN 'CALIDAD'          THEN 'Calidad'
      WHEN 'ALMACEN'          THEN 'Almacén'
      WHEN 'TALLER DE MOLDES' THEN 'Taller de moldes'
    END AS zona
  FROM public.lockers l
  LEFT JOIN public.employees e ON e.id = l.employee_id
  LEFT JOIN public.employee_uniform_sizes s ON s.employee_id = l.employee_id
)
UPDATE public.lockers l
SET zona = zonas.zona
FROM zonas
WHERE zonas.id = l.id;

-- Un número por zona (sin zona cuenta como una más).
CREATE UNIQUE INDEX IF NOT EXISTS lockers_zona_numero_uidx
  ON public.lockers (coalesce(zona, ''), numero);
