-- Un hallazgo puede compartirse entre varios departamentos y responsables.
-- department/responsible (texto) pasan a departments/responsibles (arreglos, al menos uno, sin vacíos).

ALTER TABLE public.safety_findings
  ADD COLUMN departments text[],
  ADD COLUMN responsibles text[];

UPDATE public.safety_findings
SET departments = ARRAY[department],
    responsibles = ARRAY[responsible];

ALTER TABLE public.safety_findings
  ALTER COLUMN departments SET NOT NULL,
  ALTER COLUMN responsibles SET NOT NULL,
  ADD CONSTRAINT safety_findings_departments_valid CHECK (
    cardinality(departments) > 0 AND array_position(departments, NULL) IS NULL AND '' <> ALL (departments)
  ),
  ADD CONSTRAINT safety_findings_responsibles_valid CHECK (
    cardinality(responsibles) > 0 AND array_position(responsibles, NULL) IS NULL AND '' <> ALL (responsibles)
  ),
  DROP COLUMN department,
  DROP COLUMN responsible;
