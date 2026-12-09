-- ============================================================
-- Claves de horario oficiales de RH (2026-12-09), para capturar la ruta en Plantilla.
--
--   claves_horario  + nombre: turno oficial ("2D", "2DO CICLADOS", "MIXTO 1"…)
--                   + descripcion: días de trabajo y descanso, como los da RH.
--   turno sigue siendo el turno del camión (1 a 4; 5 = no usa transporte), del que dependen las
--   capacidades y los viajes. La clave se guarda sin ceros a la izquierda ("1" = 001), como ya
--   la tienen los empleados.
--
-- Corrige 035 y 038 (domingo a viernes) y agrega 039. Los ciclados (030, 031) alternan semanas:
-- se cuentan de lunes a viernes. Corre después de 202612091600_rutas_transporte.sql. Se puede
-- volver a correr.
-- ============================================================
BEGIN;

ALTER TABLE public.claves_horario
  ADD COLUMN IF NOT EXISTS nombre text,
  ADD COLUMN IF NOT EXISTS descripcion text;

INSERT INTO public.claves_horario (clave, turno, dias, nombre, descripcion) VALUES
  ('1',  '1', '{1,2,3,4,5,6}', '1',            'Lunes a sábado · descansa domingo'),
  ('26', '1', '{1,2,3,4,5,6}', '1A',           'Lunes a sábado · descansa domingo'),
  ('2',  '2', '{3,4,5,6,0}',   '2',            'Miércoles a domingo · descansa lunes y martes'),
  ('13', '2', '{1,2,3,4,5,6}', '2A',           'Lunes a sábado · descansa domingo'),
  ('6',  '2', '{1,2,3,4,5}',   '2D',           'Lunes a viernes · descansa sábado y domingo'),
  ('7',  '2', '{1,2,3,4,5,6}', '2C',           'Lunes a sábado · descansa domingo'),
  ('30', '2', '{1,2,3,4,5}',   '2DO CICLADOS', 'Primera semana lunes a viernes, segunda lunes a sábado'),
  ('31', '2', '{1,2,3,4,5}',   '2DO CICLADOS', 'Primera semana lunes a sábado, segunda lunes a viernes'),
  ('3',  '3', '{5,6,0,1,2}',   '3',            'Viernes a martes · descansa miércoles y jueves'),
  ('16', '3', '{1,2,3,4,5}',   '3A',           'Lunes a viernes · descansa sábado y domingo'),
  ('4',  '4', '{0,1,2,3,4}',   '4',            'Domingo a jueves · descansa viernes y sábado'),
  ('5',  '5', '{}',            'MIXTO',        'Lunes a sábado · descansa domingo'),
  ('8',  '5', '{}',            'MIXTO 1',      'Lunes a viernes · descansa sábado y domingo'),
  ('35', '1', '{0,1,2,3,4,5}', '1',            'Domingo a viernes · descansa sábado'),
  ('36', '2', '{6,0,1,2,3}',   '2',            'Sábado a miércoles · descansa jueves y viernes'),
  ('38', '1', '{0,1,2,3,4,5}', '1',            'Domingo a viernes · descansa sábado'),
  ('39', '5', '{}',            'MIXTO',        'Lunes a viernes · descansa sábado y domingo')
ON CONFLICT (clave) DO UPDATE SET dias = EXCLUDED.dias, nombre = EXCLUDED.nombre, descripcion = EXCLUDED.descripcion;

COMMIT;
