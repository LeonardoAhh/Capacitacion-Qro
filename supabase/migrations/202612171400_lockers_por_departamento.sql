-- Lockers por departamento: el mismo número puede existir en Producción y en Calidad.
-- La llave deja de ser el número; cada locker es departamento + número.
-- Los ocupados toman el departamento de su empleado; los libres quedan sin departamento
-- (null) y se les asigna uno en Lockers y Uniformes.

ALTER TABLE public.lockers ADD COLUMN IF NOT EXISTS id UUID NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE public.lockers ADD COLUMN IF NOT EXISTS departamento TEXT;

UPDATE public.lockers l
SET departamento = e.departamento
FROM public.employees e
WHERE l.employee_id = e.id AND l.departamento IS NULL;

ALTER TABLE public.lockers DROP CONSTRAINT IF EXISTS lockers_pkey;
ALTER TABLE public.lockers ADD PRIMARY KEY (id);

-- Un número por departamento (sin departamento cuenta como uno más). Acentos distintos en el
-- nombre del departamento los cuida la app al comparar.
CREATE UNIQUE INDEX IF NOT EXISTS lockers_departamento_numero_uidx
  ON public.lockers (lower(btrim(coalesce(departamento, ''))), numero);
