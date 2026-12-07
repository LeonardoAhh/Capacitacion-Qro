-- Permite marcar empleados a los que no aplica locker para excluirlos del conteo "Sin locker".

ALTER TABLE public.employee_uniform_sizes
  ADD COLUMN IF NOT EXISTS locker_no_aplica BOOLEAN NOT NULL DEFAULT FALSE;
