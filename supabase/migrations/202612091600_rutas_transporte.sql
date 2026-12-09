-- ============================================================
-- Rutas de transporte (Reclutamiento), traídas de rys.
--
--   employees          + ruta, parada, colonia, clave_horario (de qué ruta viaja cada empleado)
--   rutas_transporte   Rutas autorizadas.
--   rutas_capacidad    Asientos por ruta y turno.
--   rutas_itinerario   Paradas oficiales en orden, con la hora de cada turno (null = no pasa).
--   claves_horario     Clave de horario → turno y días que trabaja (0 = domingo … 6 = sábado).
--   rutas_dias_area    Excepciones: un turno en cierta área trabaja otros días.
--   turnos_viaje       Turnos sin camión propio: en qué camión viajan cada día.
--   rutas_cargas       Foto de cada carga en bloque, para comparar altas y bajas.
--
-- Leer: dev, admin y analista (puede_usar_reclutamiento()). Escribir: solo dev, con
-- aplicar_carga_rutas(). Los catálogos se editan por SQL mientras no haya pantalla.
-- Corre después de 202612091200 y 202612091500. Se puede volver a correr.
-- ============================================================
BEGIN;

-- Rol real de la cuenta. get_my_role() devuelve 'dev' también para admin y analista
-- (202611251000_admin_igual_que_dev.sql); lo que es solo de dev usa esta.
CREATE OR REPLACE FUNCTION public.mi_rol()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE user_id = auth.uid();
$$;
REVOKE ALL ON FUNCTION public.mi_rol() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mi_rol() TO authenticated;

ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS ruta text,
  ADD COLUMN IF NOT EXISTS parada text,
  ADD COLUMN IF NOT EXISTS colonia text,
  ADD COLUMN IF NOT EXISTS clave_horario text;

CREATE TABLE IF NOT EXISTS public.rutas_transporte (
  id     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre text NOT NULL UNIQUE CHECK (length(btrim(nombre)) > 0),
  orden  integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.rutas_capacidad (
  ruta_id   uuid NOT NULL REFERENCES public.rutas_transporte(id) ON DELETE CASCADE,
  turno     text NOT NULL,
  capacidad integer NOT NULL CHECK (capacidad >= 0),
  PRIMARY KEY (ruta_id, turno)
);

CREATE TABLE IF NOT EXISTS public.rutas_itinerario (
  ruta_id    uuid NOT NULL REFERENCES public.rutas_transporte(id) ON DELETE CASCADE,
  orden      integer NOT NULL,
  colonia    text NOT NULL,
  referencia text NOT NULL,
  horarios   jsonb NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (ruta_id, orden)
);

CREATE TABLE IF NOT EXISTS public.claves_horario (
  clave text PRIMARY KEY,
  turno text NOT NULL,
  dias  smallint[] NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS public.rutas_dias_area (
  turno   text NOT NULL,
  area_id uuid NOT NULL REFERENCES public.areas(id) ON DELETE CASCADE,
  dias    smallint[] NOT NULL,
  PRIMARY KEY (turno, area_id)
);

CREATE TABLE IF NOT EXISTS public.turnos_viaje (
  turno        text NOT NULL,
  dia          smallint NOT NULL CHECK (dia BETWEEN 0 AND 6),
  turno_camion text NOT NULL,
  PRIMARY KEY (turno, dia)
);

CREATE TABLE IF NOT EXISTS public.rutas_cargas (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Fecha que trae la carga; null si se desconoce (p. ej. la anterior de rys).
  fecha       date,
  cargado_en  timestamptz NOT NULL DEFAULT now(),
  cargado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  -- [{ numero, nombre, ruta, parada, colonia, clave_horario }]
  filas       jsonb NOT NULL
);

-- ─── Permisos: leer Reclutamiento, escribir solo con la función ───
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['rutas_transporte','rutas_capacidad','rutas_itinerario','claves_horario','rutas_dias_area','turnos_viaje','rutas_cargas'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_select', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.puede_usar_reclutamiento())', t || '_select', t);
  END LOOP;
END $$;

-- ─── Carga en bloque (solo dev) ───────────────────────────────────
-- Reemplaza ruta, parada, colonia y clave de todos los empleados: quien no viene en la carga
-- queda sin ruta. Guarda la foto y devuelve cuántos se actualizaron y qué números no existen.
CREATE OR REPLACE FUNCTION public.aplicar_carga_rutas(p_filas jsonb, p_fecha date DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actualizados integer;
  v_sin_empleado text[];
  v_ruta_invalida text[];
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' AND public.mi_rol() IS DISTINCT FROM 'dev' THEN
    RAISE EXCEPTION 'Solo dev puede cargar rutas' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_filas) <> 'array' OR jsonb_array_length(p_filas) = 0 THEN
    RAISE EXCEPTION 'La carga no tiene renglones' USING ERRCODE = '22023';
  END IF;

  DROP TABLE IF EXISTS pg_temp.carga;
  CREATE TEMP TABLE carga ON COMMIT DROP AS
  SELECT DISTINCT ON (btrim(f->>'numero'))
    btrim(f->>'numero') AS numero,
    nullif(btrim(f->>'ruta'), '') AS ruta,
    nullif(btrim(f->>'parada'), '') AS parada,
    nullif(btrim(f->>'colonia'), '') AS colonia,
    nullif(btrim(f->>'clave_horario'), '') AS clave_horario
  FROM jsonb_array_elements(p_filas) f
  WHERE nullif(btrim(f->>'numero'), '') IS NOT NULL;

  SELECT array_agg(DISTINCT c.ruta) INTO v_ruta_invalida
  FROM carga c
  WHERE c.ruta IS NOT NULL AND upper(c.ruta) <> 'N/A'
    AND NOT EXISTS (SELECT 1 FROM rutas_transporte r WHERE upper(regexp_replace(r.nombre, '\s+', ' ', 'g')) = upper(regexp_replace(c.ruta, '\s+', ' ', 'g')));
  IF v_ruta_invalida IS NOT NULL THEN
    RAISE EXCEPTION 'Rutas que no existen en el catálogo: %', array_to_string(v_ruta_invalida, ', ') USING ERRCODE = '22023';
  END IF;

  -- Nombre de la ruta tal como está en el catálogo.
  UPDATE carga c SET ruta = r.nombre
  FROM rutas_transporte r
  WHERE upper(regexp_replace(r.nombre, '\s+', ' ', 'g')) = upper(regexp_replace(c.ruta, '\s+', ' ', 'g'));

  UPDATE employees e SET ruta = NULL, parada = NULL, colonia = NULL, clave_horario = NULL
  WHERE e.ruta IS NOT NULL AND NOT EXISTS (SELECT 1 FROM carga c WHERE c.numero = btrim(e.numero));

  UPDATE employees e SET ruta = c.ruta, parada = c.parada, colonia = c.colonia, clave_horario = c.clave_horario
  FROM carga c WHERE c.numero = btrim(e.numero);
  GET DIAGNOSTICS v_actualizados = ROW_COUNT;

  SELECT coalesce(array_agg(c.numero ORDER BY c.numero), '{}') INTO v_sin_empleado
  FROM carga c WHERE NOT EXISTS (SELECT 1 FROM employees e WHERE btrim(e.numero) = c.numero);

  INSERT INTO rutas_cargas (fecha, filas)
  SELECT p_fecha, coalesce(jsonb_agg(jsonb_build_object(
    'numero', c.numero, 'nombre', e.nombre, 'ruta', c.ruta, 'parada', c.parada,
    'colonia', c.colonia, 'clave_horario', c.clave_horario) ORDER BY c.numero), '[]'::jsonb)
  FROM carga c LEFT JOIN employees e ON btrim(e.numero) = c.numero;

  RETURN jsonb_build_object('actualizados', v_actualizados, 'sin_empleado', to_jsonb(v_sin_empleado));
END;
$$;

REVOKE ALL ON FUNCTION public.aplicar_carga_rutas(jsonb, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aplicar_carga_rutas(jsonb, date) TO authenticated, service_role;

COMMIT;

-- ─── Datos de rys (src/lib/transporte-routes.ts, hooks/useRutas.ts, lib/route-itineraries.ts) ───
INSERT INTO public.rutas_transporte (nombre, orden) VALUES
  ('R1- QUERETARO- PIE DE LA CUESTA', 1),
  ('R2- SAN JOSE ITURBIDE', 2),
  ('R3- SAN JOSE ITURBIDE 2', 3),
  ('R4-SANTA ROSA', 4),
  ('R5- QUERETARO-AV. DE LA LUZ', 5),
  ('R6- AV. DE LA LUZ - PASEOS QUERETARO', 6)
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO public.rutas_capacidad (ruta_id, turno, capacidad)
SELECT r.id, c.turno, c.capacidad FROM (VALUES
  ('R1- QUERETARO- PIE DE LA CUESTA', '1', 21),
  ('R2- SAN JOSE ITURBIDE', '1', 21),
  ('R3- SAN JOSE ITURBIDE 2', '1', 14),
  ('R4-SANTA ROSA', '1', 21),
  ('R5- QUERETARO-AV. DE LA LUZ', '1', 21),
  ('R6- AV. DE LA LUZ - PASEOS QUERETARO', '1', 21),
  ('R1- QUERETARO- PIE DE LA CUESTA', '2', 21),
  ('R2- SAN JOSE ITURBIDE', '2', 21),
  ('R3- SAN JOSE ITURBIDE 2', '2', 14),
  ('R4-SANTA ROSA', '2', 21),
  ('R5- QUERETARO-AV. DE LA LUZ', '2', 21),
  ('R6- AV. DE LA LUZ - PASEOS QUERETARO', '2', 21),
  ('R1- QUERETARO- PIE DE LA CUESTA', '3', 21),
  ('R2- SAN JOSE ITURBIDE', '3', 21),
  ('R4-SANTA ROSA', '3', 21),
  ('R5- QUERETARO-AV. DE LA LUZ', '3', 21),
  ('R6- AV. DE LA LUZ - PASEOS QUERETARO', '3', 21),
  ('R1- QUERETARO- PIE DE LA CUESTA', '4', 21),
  ('R2- SAN JOSE ITURBIDE', '4', 21),
  ('R4-SANTA ROSA', '4', 21),
  ('R5- QUERETARO-AV. DE LA LUZ', '4', 21),
  ('R6- AV. DE LA LUZ - PASEOS QUERETARO', '4', 21)
) AS c(ruta, turno, capacidad)
JOIN public.rutas_transporte r ON r.nombre = c.ruta
ON CONFLICT (ruta_id, turno) DO NOTHING;

INSERT INTO public.claves_horario (clave, turno, dias) VALUES
  ('0', '5', '{}'::smallint[]),
  ('1', '1', '{1,2,3,4,5,6}'::smallint[]),
  ('2', '2', '{3,4,5,6,0}'::smallint[]),
  ('3', '3', '{5,6,0,1,2}'::smallint[]),
  ('4', '4', '{0,1,2,3,4}'::smallint[]),
  ('5', '5', '{}'::smallint[]),
  ('6', '2', '{1,2,3,4,5}'::smallint[]),
  ('7', '2', '{1,2,3,4,5,6}'::smallint[]),
  ('8', '5', '{}'::smallint[]),
  ('13', '2', '{1,2,3,4,5,6}'::smallint[]),
  ('16', '3', '{1,2,3,4,5}'::smallint[]),
  ('26', '1', '{1,2,3,4,5,6}'::smallint[]),
  ('27', '4', '{0,1,2,3,4}'::smallint[]),
  ('30', '2', '{1,2,3,4,5}'::smallint[]),
  ('31', '2', '{1,2,3,4,5}'::smallint[]),
  ('32', '2', '{3,4,5,6,0}'::smallint[]),
  ('33', '5', '{}'::smallint[]),
  ('35', '1', '{1,2,3,4,5,6}'::smallint[]),
  ('36', '2', '{6,0,1,2,3}'::smallint[]),
  ('38', '1', '{1,2,3,4,5,6}'::smallint[])
ON CONFLICT (clave) DO NOTHING;

INSERT INTO public.rutas_itinerario (ruta_id, orden, colonia, referencia, horarios)
SELECT r.id, p.orden, p.colonia, p.referencia, p.horarios FROM (VALUES
  ('R1- QUERETARO- PIE DE LA CUESTA', 1, 'PIE DE LA CUESTA', 'TRÁNSITO, FRENTE AL OXXO', '{"1":"04:40","2":"12:40","3":"20:40"}'::jsonb),
  ('R1- QUERETARO- PIE DE LA CUESTA', 2, 'PIE DE LA CUESTA', 'EN EL CIDESI', '{"1":"04:42","2":"12:42","3":"20:42"}'::jsonb),
  ('R1- QUERETARO- PIE DE LA CUESTA', 3, 'PIE DE LA CUESTA', 'FRENTE AL ELEKTRA', '{"1":"04:43","2":"12:43","3":"20:43"}'::jsonb),
  ('R1- QUERETARO- PIE DE LA CUESTA', 4, 'TLÁLOC', 'ESQ. SOMBRERETE, EN EL PUESTO DE PERIÓDICOS', '{"1":"04:48","2":"12:48","3":"20:48"}'::jsonb),
  ('R1- QUERETARO- PIE DE LA CUESTA', 5, 'PIE DE LA CUESTA', 'ESQ. PASEO DE LA CONSTITUCIÓN, FARMACIA DIAGNÓSTICA', '{"1":"04:54","2":"12:54","3":"20:54"}'::jsonb),
  ('R1- QUERETARO- PIE DE LA CUESTA', 6, 'PIE DE LA CUESTA', 'EN LA BODEGA AURRERA', '{"1":"04:57","2":"12:57","3":"20:57"}'::jsonb),
  ('R1- QUERETARO- PIE DE LA CUESTA', 7, 'PIE DE LA CUESTA', 'ESQ. BLVD. DE LA NACIÓN, EN EL OXXO', '{"1":"05:01","2":"13:01","3":"21:01"}'::jsonb),
  ('R1- QUERETARO- PIE DE LA CUESTA', 8, 'PIE DE LA CUESTA', 'EN EL OXXO DE LOS PILARES', '{"1":"05:05","2":"13:05","3":"21:05"}'::jsonb),
  ('R1- QUERETARO- PIE DE LA CUESTA', 9, 'PIE DE LA CUESTA', 'ESQ. BELÉN, EN LA LLANTERA LOS VEGA / TIENDA NETO', '{"1":"05:09","2":"13:09","3":"21:09"}'::jsonb),
  ('R1- QUERETARO- PIE DE LA CUESTA', 10, 'PIE DE LA CUESTA', 'ESQ. CALLE DE LA AMARGURA, EN LA PANADERÍA LECAROZ', '{"1":"05:12","2":"13:12","3":"21:12"}'::jsonb),
  ('R1- QUERETARO- PIE DE LA CUESTA', 11, 'PIE DE LA CUESTA', 'ESQ. CONCORDIA, ANTES DEL SEMAFORO', '{"1":"05:16","2":"13:16","3":"21:16"}'::jsonb),
  ('R1- QUERETARO- PIE DE LA CUESTA', 12, 'PIE DE LA CUESTA', 'FRENTE A LA CARNICERÍA "LOS PADILLAS"', '{"1":"05:18","2":"13:18","3":"21:18"}'::jsonb),
  ('R1- QUERETARO- PIE DE LA CUESTA', 13, 'AV. PEDREGAL', 'SEGUNDA PARADA DE CAMIONES', '{"1":"05:20","2":"13:20","3":"21:20"}'::jsonb),
  ('R1- QUERETARO- PIE DE LA CUESTA', 14, 'KM. 15', 'PARADA DE CAMIONES', '{"1":"05:30","2":"13:30","3":"21:30"}'::jsonb),
  ('R1- QUERETARO- PIE DE LA CUESTA', 15, 'VIÑOPLASTIC', 'PLANTA', '{"1":"05:50","2":"13:50","3":"21:50"}'::jsonb),
  ('R2- SAN JOSE ITURBIDE', 1, 'SAN JOSÉ ITURBIDE', 'PARADA EN LA ESCUELA 5 DE MAYO', '{"1":"04:40","2":"12:40","3":"20:10"}'::jsonb),
  ('R2- SAN JOSE ITURBIDE', 2, 'SAN JOSÉ ITURBIDE', 'PARADA STEREN', '{"1":"04:45","2":"12:45","3":"20:15"}'::jsonb),
  ('R2- SAN JOSE ITURBIDE', 3, 'SAN JOSÉ ITURBIDE', 'PRADOS DEL ROSARIO, PARADA EN LA ESCUELA', '{"1":"04:48","2":"12:48","3":"20:18"}'::jsonb),
  ('R2- SAN JOSE ITURBIDE', 4, 'SAN JOSÉ ITURBIDE', 'CRUZ ROJA MEXICANA', '{"1":"04:55","2":"12:55","3":"20:25"}'::jsonb),
  ('R2- SAN JOSE ITURBIDE', 5, 'SAN JOSÉ ITURBIDE', 'PARADA DE AUTOBUSES DE COPPEL', '{"1":"05:00","2":"13:00","3":"20:30"}'::jsonb),
  ('R2- SAN JOSE ITURBIDE', 6, 'SAN JOSÉ ITURBIDE', 'PARADA DE LA ALAMEDA', '{"1":"05:02","2":"13:02","3":"20:32"}'::jsonb),
  ('R2- SAN JOSE ITURBIDE', 7, 'SAN JOSÉ ITURBIDE', 'PARADA DE MA. TERESA', '{"1":"05:05","2":"13:05","3":"20:35"}'::jsonb),
  ('R2- SAN JOSE ITURBIDE', 8, 'SAN JOSÉ ITURBIDE', 'PARADA EN EL MODELORAMA, SOBRE CARRETERA', '{"1":"05:08","2":"13:08","3":"20:38"}'::jsonb),
  ('R2- SAN JOSE ITURBIDE', 9, 'PUERTO CARROZA', 'PARADA DE AUTOBUSES, SOBRE CARRETERA', '{"1":"05:18","2":"13:18","3":"20:48"}'::jsonb),
  ('R2- SAN JOSE ITURBIDE', 10, 'OJO DE AGUA', 'PARADA ENTRADA A LA COMUNIDAD, SOBRE CARRETERA', '{"1":"05:23","2":"13:23","3":"20:53"}'::jsonb),
  ('R2- SAN JOSE ITURBIDE', 11, 'RINCÓN DE OJO DE AGUA', 'P. ENTRONQUE, ENTRANDO A LA COMUNIDAD, PARADA DE AUTOBUSES SOBRE CARRETERA', '{"1":"05:30","2":"13:30","3":"21:00"}'::jsonb),
  ('R2- SAN JOSE ITURBIDE', 12, 'RINCÓN DE OJO DE AGUA', 'PARADA EN EL ENTRONQUE', '{"1":"05:35","2":"13:35","3":"21:05"}'::jsonb),
  ('R2- SAN JOSE ITURBIDE', 13, 'LA LUZ', 'PARADA EN EL PUENTE PEATONAL', '{"1":null,"2":null,"3":"21:10"}'::jsonb),
  ('R2- SAN JOSE ITURBIDE', 14, 'LA LUZ', 'PARADA EN LA IGLESIA', '{"1":null,"2":null,"3":"21:15"}'::jsonb),
  ('R2- SAN JOSE ITURBIDE', 15, 'LA BARRETA', 'TIENDA, EN LA ENTRADA', '{"1":null,"2":null,"3":"21:35"}'::jsonb),
  ('R2- SAN JOSE ITURBIDE', 16, 'LOS MATERIALES', 'ENTRADA A BUENAVISTA, FRENTE A LA GASOLINERA SHELL', '{"1":null,"2":null,"3":"21:40"}'::jsonb),
  ('R2- SAN JOSE ITURBIDE', 17, 'BUENAVISTA', 'PARADA FRENTE A BARCO DE MARISCOS CHILOS', '{"1":null,"2":null,"3":"21:41"}'::jsonb),
  ('R2- SAN JOSE ITURBIDE', 18, 'BUENAVISTA', 'PARADA DE AUTOBUSES, SECUNDARIA', '{"1":null,"2":null,"3":"21:45"}'::jsonb),
  ('R2- SAN JOSE ITURBIDE', 19, 'VIÑOPLASTIC', 'PLANTA', '{"1":"05:50","2":"13:50","3":"21:50"}'::jsonb),
  ('R3- SAN JOSE ITURBIDE 2', 1, 'LA LUZ', 'PARADA EN EL PUENTE PEATONAL', '{"1":"04:55","2":"12:55"}'::jsonb),
  ('R3- SAN JOSE ITURBIDE 2', 2, 'LA LUZ', 'PARADA EN LA IGLESIA', '{"1":"04:57","2":"12:57"}'::jsonb),
  ('R3- SAN JOSE ITURBIDE 2', 3, 'LA LUZ', 'PARADA EN LA CURVA DE LA RECICLADORA', '{"1":"05:04","2":"13:04"}'::jsonb),
  ('R3- SAN JOSE ITURBIDE 2', 4, 'LA BARRETA', 'TIENDA, EN LA ENTRADA', '{"1":"05:13","2":"13:13"}'::jsonb),
  ('R3- SAN JOSE ITURBIDE 2', 5, 'LA MONJA', 'SOBRE CARR. EN EL PUENTE PEATONAL', '{"1":"05:22","2":"13:22"}'::jsonb),
  ('R3- SAN JOSE ITURBIDE 2', 6, 'LA MONJA', 'EN LA TERRACERÍA DE LA CURVA, EN LA CASITA CON BARDA DE PIEDRA CON 2 POSTES DE LUZ', '{"1":"05:23","2":"13:23"}'::jsonb),
  ('R3- SAN JOSE ITURBIDE 2', 7, 'BUENAVISTA', 'PARADA SOBRE CARR. A SAN MIGUEL, EN MATERIALES BELTRÁN', '{"1":"05:29","2":"13:29"}'::jsonb),
  ('R3- SAN JOSE ITURBIDE 2', 8, 'BUENAVISTA', 'PARADA FRENTE AL BARCO DE CHILOS', '{"1":"05:31","2":"13:31"}'::jsonb),
  ('R3- SAN JOSE ITURBIDE 2', 9, 'BUENAVISTA', 'PARADA DE AUTOBUSES DE LA SECUNDARIA', '{"1":"05:32","2":"13:32"}'::jsonb),
  ('R3- SAN JOSE ITURBIDE 2', 10, 'VIÑOPLASTIC', 'PLANTA', '{"1":"05:50","2":"13:50"}'::jsonb),
  ('R4-SANTA ROSA', 1, 'SANTA ROSA', 'EN EL PUENTE DE LA CRUZ', '{"1":"04:55","2":"12:55","3":"20:55"}'::jsonb),
  ('R4-SANTA ROSA', 2, 'SANTA ROSA', 'EN EL PUENTE DE LAS ROSAS', '{"1":"04:57","2":"12:57","3":"20:57"}'::jsonb),
  ('R4-SANTA ROSA', 3, 'SANTA ROSA', 'C. INDEPENDENCIA, PARADA DE CAMIONES PRIMARIA EMILIANO ZAPATA', '{"1":"05:02","2":"13:02","3":"21:02"}'::jsonb),
  ('R4-SANTA ROSA', 4, 'MONTENEGRO', 'LONCHERÍA LILI', '{"1":"05:07","2":"13:07","3":"21:07"}'::jsonb),
  ('R4-SANTA ROSA', 5, 'HDA SANTA ROSA', 'FARMACIA GDL', '{"1":"05:12","2":"13:12","3":"21:12"}'::jsonb),
  ('R4-SANTA ROSA', 6, 'HDA SANTA ROSA', 'ENFRENTE AL WATER HOUSE', '{"1":"05:15","2":"13:15","3":"21:15"}'::jsonb),
  ('R4-SANTA ROSA', 7, 'FRACC. MONTENEGRO', 'PARADA DE CAMIONES HUIZACHE', '{"1":"05:22","2":"13:22","3":"21:22"}'::jsonb),
  ('R4-SANTA ROSA', 8, 'FRACC. MONTENEGRO', 'PARADA EN LA CALLE YUCA Y BLVD. MONTENEGRO', '{"1":"05:23","2":"13:23","3":"21:23"}'::jsonb),
  ('R4-SANTA ROSA', 9, 'PTO AGUIRRE', 'PARADA EN LA TORTILLERÍA', '{"1":"05:33","2":"13:33","3":"21:33"}'::jsonb),
  ('R4-SANTA ROSA', 10, 'PTO AGUIRRE', 'PARADA EN EL MEZQUITE', '{"1":"05:35","2":"13:35","3":"21:35"}'::jsonb),
  ('R4-SANTA ROSA', 11, 'VIÑOPLASTIC', 'PLANTA', '{"1":"05:50","2":"13:50","3":"21:50"}'::jsonb),
  ('R5- QUERETARO-AV. DE LA LUZ', 1, 'AV. DE LA LUZ', 'ESQ. MATLAZINCAS, EN LA FARMACIA GUADALAJARA', '{"1":"04:48","2":"12:48","3":"20:48"}'::jsonb),
  ('R5- QUERETARO-AV. DE LA LUZ', 2, 'PROL. BERNARDO QUINTANA', 'PARADA DE CAMIONES, FRENTE AL TALLER DE MOTOS CRYS RIDER', '{"1":"04:50","2":"12:50","3":"20:50"}'::jsonb),
  ('R5- QUERETARO-AV. DE LA LUZ', 3, 'PROL. BERNARDO QUINTANA', 'PARADA EN LA ESQUINA DEL CAMINO A SAN PEDRO MÁRTIR', '{"1":"04:53","2":"12:53","3":"20:53"}'::jsonb),
  ('R5- QUERETARO-AV. DE LA LUZ', 4, 'PLAZA DEL SOL', 'EN EL KFC', '{"1":"04:58","2":"12:58","3":"20:58"}'::jsonb),
  ('R5- QUERETARO-AV. DE LA LUZ', 5, 'OBRERA', 'PARADA DE CAMIONES, EN EL OXXO DE LA CALLE COAHUILA', '{"1":"05:05","2":"13:05","3":"21:05"}'::jsonb),
  ('R5- QUERETARO-AV. DE LA LUZ', 6, '5 DE FEBRERO', 'PARADA EN EL PUENTE PEATONAL DE TREMEC', '{"1":"05:15","2":"13:15","3":"21:15"}'::jsonb),
  ('R5- QUERETARO-AV. DE LA LUZ', 7, 'SALITRE', 'FRENTE AL JARDÍN', '{"1":"05:25","2":"13:25","3":"21:25"}'::jsonb),
  ('R5- QUERETARO-AV. DE LA LUZ', 8, 'SANTA CATARINA', 'PARADA DE CAMIONES', '{"1":"05:40","2":"13:40","3":"21:40"}'::jsonb),
  ('R5- QUERETARO-AV. DE LA LUZ', 9, 'SAN ISIDRO', 'PARADA DE CAMIONES', '{"1":"05:43","2":"13:43","3":"21:43"}'::jsonb),
  ('R5- QUERETARO-AV. DE LA LUZ', 10, 'COREA', 'PARADA DE CAMIONES', '{"1":"05:45","2":"13:45","3":"21:45"}'::jsonb),
  ('R5- QUERETARO-AV. DE LA LUZ', 11, 'VIÑOPLASTIC', 'PLANTA', '{"1":"05:50","2":"13:50","3":"21:50"}'::jsonb),
  ('R6- AV. DE LA LUZ - PASEOS QUERETARO', 1, 'PEÑAFLOR', 'BODEGA AURRERA PEÑAFLOR', '{"1":"04:35","2":"12:35","3":"20:35"}'::jsonb),
  ('R6- AV. DE LA LUZ - PASEOS QUERETARO', 2, 'AV. DE LA LUZ', 'PARADA DE CAMIONES ESQ. MAYAS', '{"1":"04:45","2":"12:45","3":"20:45"}'::jsonb),
  ('R6- AV. DE LA LUZ - PASEOS QUERETARO', 3, 'AV. DE LA LUZ', 'PARADA DE CAMIONES, FRENTE A BODEGA AURRERA', '{"1":"04:48","2":"12:48","3":"20:48"}'::jsonb),
  ('R6- AV. DE LA LUZ - PASEOS QUERETARO', 4, 'PASEO QUERÉTARO', 'PASEO QUERÉTARO ESQ. PIRINEOS', '{"1":"04:58","2":"12:58","3":"20:58"}'::jsonb),
  ('R6- AV. DE LA LUZ - PASEOS QUERETARO', 5, 'PASEO QUERÉTARO', 'PARADA DE CAMIONES, FRENTE AL INSPIRE GYM', '{"1":"05:00","2":"13:00","3":"21:00"}'::jsonb),
  ('R6- AV. DE LA LUZ - PASEOS QUERETARO', 6, 'PASEO QUERÉTARO', 'PASEO QUERÉTARO ESQ. PLAN DE SAN LUIS', '{"1":"05:04","2":"13:04","3":"21:04"}'::jsonb),
  ('R6- AV. DE LA LUZ - PASEOS QUERETARO', 7, 'PASEO QUERÉTARO', 'PARADA DE CAMIONES EN EL ASTURIANO AV. SAN DANIEL', '{"1":"05:07","2":"13:07","3":"21:07"}'::jsonb),
  ('R6- AV. DE LA LUZ - PASEOS QUERETARO', 8, 'PASEO QUERÉTARO', 'PARADA EN LA PANADERÍA LECAROZ', '{"1":"05:10","2":"13:10","3":"21:10"}'::jsonb),
  ('R6- AV. DE LA LUZ - PASEOS QUERETARO', 9, 'PASEO QUERÉTARO', 'PARADA EN EL OXXO DE PUERTAS DE SAN MIGUEL', '{"1":"05:13","2":"13:13","3":"21:13"}'::jsonb),
  ('R6- AV. DE LA LUZ - PASEOS QUERETARO', 10, 'PASEO QUERÉTARO', 'PARADA EN OXXO DE JUNCOS', '{"1":"05:15","2":"13:15","3":"21:15"}'::jsonb),
  ('R6- AV. DE LA LUZ - PASEOS QUERETARO', 11, 'MOMPANÍ', 'PARADA EN EL TOPE, FRENTE A LA FERRETERÍA JOSUÉ', '{"1":"05:20","2":"13:20","3":"21:20"}'::jsonb),
  ('R6- AV. DE LA LUZ - PASEOS QUERETARO', 12, 'VIÑOPLASTIC', 'PLANTA', '{"1":"05:50","2":"13:50","3":"21:50"}'::jsonb)
) AS p(ruta, orden, colonia, referencia, horarios)
JOIN public.rutas_transporte r ON r.nombre = p.ruta
ON CONFLICT (ruta_id, orden) DO NOTHING;


-- Turno 2 en estas áreas trabaja de lunes a sábado (en rys, por sección).
INSERT INTO public.rutas_dias_area (turno, area_id, dias)
SELECT '2', a.id, '{1,2,3,4,5,6}'::smallint[]
FROM public.areas a
WHERE public.clave_catalogo(a.name) IN (public.clave_catalogo('A. CALIDAD 2DO TURNO'), public.clave_catalogo('ALMACÉN 2DO TURNO'))
ON CONFLICT (turno, area_id) DO NOTHING;

-- El turno 4 no tiene camión propio: domingo viaja con el 1, lunes y martes con el 2, miércoles y jueves con el 3.
INSERT INTO public.turnos_viaje (turno, dia, turno_camion) VALUES
  ('4', 0, '1'), ('4', 1, '2'), ('4', 2, '2'), ('4', 3, '3'), ('4', 4, '3')
ON CONFLICT (turno, dia) DO NOTHING;
