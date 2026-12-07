-- Fecha manual histórica de última entrega de uniforme por empleado.

ALTER TABLE public.employee_uniform_sizes
  ADD COLUMN IF NOT EXISTS ultima_entrega DATE;
