-- ============================================================
-- Departamento SEGURIDAD E HIGIENE con su jefe.
--
-- Estaba solo en el catálogo del código (jefes de área) y lo usan los hallazgos de Seguridad e
-- Higiene. Su jefa no está en Plantilla, así que se guarda por nombre.
-- Se puede volver a correr.
-- ============================================================
BEGIN;

INSERT INTO public.departments (name)
VALUES ('SEGURIDAD E HIGIENE')
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.department_heads (department_id, nombre)
SELECT d.id, 'LEÓN TORRES MARIA VANESSA'
FROM public.departments d
WHERE d.name = 'SEGURIDAD E HIGIENE'
ON CONFLICT DO NOTHING;

COMMIT;
