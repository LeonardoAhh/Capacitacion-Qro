-- Género del empleado en Plantilla (Hombre / Mujer). Decide su zona de lockers en Producción y
-- Mantenimiento (Producción Hombres o Mujeres). El corte de playera queda solo para el uniforme,
-- porque los departamentos con playera unisex no lo capturan. Se pide en el alta y se edita en la ficha.
-- Carga inicial: lista de RH por número de empleado (371 personas, MASCULINO → Hombre, FEMENINO → Mujer).

ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS genero TEXT
  CHECK (genero IS NULL OR genero IN ('Hombre', 'Mujer'));

UPDATE public.employees e
SET genero = v.genero
FROM (VALUES
  ('3', 'Hombre'), ('4', 'Mujer'), ('7', 'Hombre'), ('54', 'Hombre'), ('123', 'Hombre'), ('330', 'Mujer'),
  ('400', 'Hombre'), ('421', 'Mujer'), ('645', 'Mujer'), ('773', 'Mujer'), ('913', 'Hombre'), ('1102', 'Mujer'),
  ('1106', 'Mujer'), ('1112', 'Hombre'), ('1130', 'Hombre'), ('1131', 'Hombre'), ('1185', 'Mujer'), ('1318', 'Hombre'),
  ('1369', 'Mujer'), ('1428', 'Mujer'), ('1444', 'Mujer'), ('1467', 'Mujer'), ('1473', 'Mujer'), ('1496', 'Hombre'),
  ('1526', 'Mujer'), ('1528', 'Mujer'), ('1539', 'Mujer'), ('1542', 'Mujer'), ('1635', 'Hombre'), ('1671', 'Hombre'),
  ('1677', 'Mujer'), ('1715', 'Mujer'), ('1717', 'Mujer'), ('1719', 'Mujer'), ('1731', 'Hombre'), ('1757', 'Hombre'),
  ('1793', 'Mujer'), ('1877', 'Mujer'), ('1997', 'Mujer'), ('1998', 'Hombre'), ('2010', 'Mujer'), ('2034', 'Mujer'),
  ('2035', 'Hombre'), ('2038', 'Hombre'), ('2043', 'Hombre'), ('2076', 'Hombre'), ('2095', 'Mujer'), ('2099', 'Mujer'),
  ('2106', 'Mujer'), ('2154', 'Hombre'), ('2160', 'Hombre'), ('2172', 'Mujer'), ('2193', 'Mujer'), ('2201', 'Mujer'),
  ('2215', 'Hombre'), ('2227', 'Hombre'), ('2247', 'Mujer'), ('2249', 'Mujer'), ('2254', 'Mujer'), ('2260', 'Hombre'),
  ('2277', 'Mujer'), ('2286', 'Mujer'), ('2305', 'Mujer'), ('2315', 'Mujer'), ('2317', 'Mujer'), ('2330', 'Hombre'),
  ('2338', 'Mujer'), ('2341', 'Hombre'), ('2348', 'Hombre'), ('2350', 'Mujer'), ('2365', 'Mujer'), ('2391', 'Mujer'),
  ('2393', 'Mujer'), ('2400', 'Mujer'), ('2402', 'Mujer'), ('2420', 'Mujer'), ('2440', 'Mujer'), ('2461', 'Hombre'),
  ('2479', 'Mujer'), ('2494', 'Mujer'), ('2545', 'Mujer'), ('2550', 'Mujer'), ('2572', 'Mujer'), ('2617', 'Mujer'),
  ('2618', 'Mujer'), ('2635', 'Hombre'), ('2645', 'Mujer'), ('2649', 'Hombre'), ('2672', 'Mujer'), ('2676', 'Mujer'),
  ('2698', 'Hombre'), ('2706', 'Mujer'), ('2708', 'Mujer'), ('2710', 'Mujer'), ('2714', 'Hombre'), ('2725', 'Hombre'),
  ('2734', 'Hombre'), ('2741', 'Hombre'), ('2863', 'Mujer'), ('2874', 'Mujer'), ('2912', 'Mujer'), ('2916', 'Mujer'),
  ('2932', 'Mujer'), ('2934', 'Mujer'), ('2942', 'Mujer'), ('2943', 'Mujer'), ('2946', 'Mujer'), ('2949', 'Mujer'),
  ('2950', 'Mujer'), ('2951', 'Hombre'), ('2967', 'Mujer'), ('2974', 'Hombre'), ('2981', 'Mujer'), ('2994', 'Hombre'),
  ('2996', 'Mujer'), ('3079', 'Mujer'), ('3088', 'Hombre'), ('3093', 'Mujer'), ('3105', 'Hombre'), ('3144', 'Mujer'),
  ('3154', 'Hombre'), ('3155', 'Hombre'), ('3160', 'Mujer'), ('3163', 'Mujer'), ('3166', 'Mujer'), ('3168', 'Hombre'),
  ('3190', 'Mujer'), ('3198', 'Mujer'), ('3202', 'Mujer'), ('3204', 'Hombre'), ('3226', 'Hombre'), ('3232', 'Hombre'),
  ('3256', 'Hombre'), ('3257', 'Hombre'), ('3263', 'Hombre'), ('3266', 'Hombre'), ('3276', 'Mujer'), ('3289', 'Hombre'),
  ('3306', 'Mujer'), ('3310', 'Hombre'), ('3316', 'Hombre'), ('3324', 'Hombre'), ('3366', 'Mujer'), ('3375', 'Mujer'),
  ('3376', 'Mujer'), ('3381', 'Mujer'), ('3385', 'Hombre'), ('3389', 'Mujer'), ('3396', 'Hombre'), ('3398', 'Mujer'),
  ('3414', 'Hombre'), ('3432', 'Mujer'), ('3466', 'Hombre'), ('3471', 'Mujer'), ('3473', 'Hombre'), ('3520', 'Mujer'),
  ('3531', 'Hombre'), ('3534', 'Hombre'), ('3536', 'Mujer'), ('3537', 'Mujer'), ('3548', 'Hombre'), ('3563', 'Mujer'),
  ('3576', 'Mujer'), ('3582', 'Mujer'), ('3593', 'Hombre'), ('3600', 'Hombre'), ('3610', 'Hombre'), ('3611', 'Mujer'),
  ('3624', 'Mujer'), ('3650', 'Hombre'), ('3669', 'Mujer'), ('3671', 'Hombre'), ('3672', 'Mujer'), ('3678', 'Hombre'),
  ('3680', 'Mujer'), ('3694', 'Mujer'), ('3706', 'Hombre'), ('3734', 'Hombre'), ('3745', 'Mujer'), ('3754', 'Hombre'),
  ('3772', 'Hombre'), ('3773', 'Mujer'), ('3780', 'Hombre'), ('3785', 'Hombre'), ('3796', 'Hombre'), ('3801', 'Hombre'),
  ('3809', 'Hombre'), ('3816', 'Hombre'), ('3818', 'Mujer'), ('3831', 'Mujer'), ('3836', 'Mujer'), ('3853', 'Mujer'),
  ('3870', 'Mujer'), ('3881', 'Mujer'), ('3882', 'Mujer'), ('3883', 'Mujer'), ('3897', 'Mujer'), ('3899', 'Mujer'),
  ('3930', 'Hombre'), ('3932', 'Mujer'), ('3942', 'Mujer'), ('3945', 'Hombre'), ('3957', 'Mujer'), ('3959', 'Hombre'),
  ('3960', 'Hombre'), ('3983', 'Mujer'), ('3997', 'Mujer'), ('3999', 'Mujer'), ('4000', 'Mujer'), ('4010', 'Hombre'),
  ('4014', 'Mujer'), ('4017', 'Mujer'), ('4028', 'Mujer'), ('4040', 'Mujer'), ('4041', 'Hombre'), ('4042', 'Mujer'),
  ('4044', 'Hombre'), ('4049', 'Mujer'), ('4054', 'Mujer'), ('4059', 'Mujer'), ('4061', 'Mujer'), ('4063', 'Mujer'),
  ('4065', 'Hombre'), ('4068', 'Hombre'), ('4069', 'Mujer'), ('4077', 'Mujer'), ('4078', 'Mujer'), ('4084', 'Mujer'),
  ('4090', 'Mujer'), ('4096', 'Hombre'), ('4097', 'Hombre'), ('4098', 'Hombre'), ('4103', 'Mujer'), ('4106', 'Hombre'),
  ('4111', 'Hombre'), ('4114', 'Mujer'), ('4115', 'Hombre'), ('4116', 'Mujer'), ('4117', 'Mujer'), ('4125', 'Mujer'),
  ('4128', 'Mujer'), ('4129', 'Hombre'), ('4133', 'Mujer'), ('4137', 'Mujer'), ('4138', 'Mujer'), ('4142', 'Hombre'),
  ('4143', 'Mujer'), ('4144', 'Hombre'), ('4146', 'Mujer'), ('4147', 'Mujer'), ('4154', 'Mujer'), ('4162', 'Mujer'),
  ('4165', 'Mujer'), ('4168', 'Mujer'), ('4169', 'Mujer'), ('4172', 'Mujer'), ('4177', 'Mujer'), ('4178', 'Mujer'),
  ('4179', 'Hombre'), ('4180', 'Mujer'), ('4185', 'Hombre'), ('4188', 'Mujer'), ('4189', 'Hombre'), ('4192', 'Hombre'),
  ('4193', 'Mujer'), ('4201', 'Hombre'), ('4202', 'Hombre'), ('4203', 'Mujer'), ('4208', 'Mujer'), ('4209', 'Hombre'),
  ('4225', 'Mujer'), ('4226', 'Hombre'), ('4228', 'Hombre'), ('4229', 'Mujer'), ('4230', 'Hombre'), ('4231', 'Hombre'),
  ('4233', 'Mujer'), ('4234', 'Mujer'), ('4235', 'Hombre'), ('4239', 'Mujer'), ('4240', 'Mujer'), ('4251', 'Mujer'),
  ('4256', 'Hombre'), ('4259', 'Mujer'), ('4260', 'Mujer'), ('4262', 'Hombre'), ('4265', 'Mujer'), ('4268', 'Hombre'),
  ('4270', 'Hombre'), ('4272', 'Mujer'), ('4275', 'Mujer'), ('4276', 'Hombre'), ('4280', 'Mujer'), ('4281', 'Mujer'),
  ('4282', 'Mujer'), ('4285', 'Hombre'), ('4291', 'Hombre'), ('4292', 'Mujer'), ('4294', 'Mujer'), ('4295', 'Hombre'),
  ('4299', 'Mujer'), ('4303', 'Mujer'), ('4304', 'Hombre'), ('4308', 'Mujer'), ('4312', 'Mujer'), ('4320', 'Mujer'),
  ('4323', 'Mujer'), ('4326', 'Hombre'), ('4327', 'Mujer'), ('4328', 'Mujer'), ('4330', 'Hombre'), ('4335', 'Mujer'),
  ('4336', 'Mujer'), ('4337', 'Hombre'), ('4338', 'Hombre'), ('4349', 'Mujer'), ('4354', 'Hombre'), ('4356', 'Mujer'),
  ('4360', 'Mujer'), ('4365', 'Mujer'), ('4367', 'Mujer'), ('4368', 'Hombre'), ('4370', 'Mujer'), ('4371', 'Mujer'),
  ('4375', 'Hombre'), ('4376', 'Mujer'), ('4377', 'Mujer'), ('4378', 'Mujer'), ('4379', 'Hombre'), ('4381', 'Mujer'),
  ('4383', 'Hombre'), ('4385', 'Mujer'), ('4388', 'Mujer'), ('4390', 'Mujer'), ('4393', 'Mujer'), ('4394', 'Hombre'),
  ('4396', 'Hombre'), ('4398', 'Mujer'), ('4401', 'Mujer'), ('4403', 'Mujer'), ('4405', 'Mujer'), ('4406', 'Mujer'),
  ('4407', 'Hombre'), ('4408', 'Mujer'), ('4412', 'Mujer'), ('4414', 'Mujer'), ('4416', 'Hombre'), ('4417', 'Mujer'),
  ('4418', 'Hombre'), ('4419', 'Mujer'), ('4420', 'Mujer'), ('4421', 'Mujer'), ('4422', 'Mujer'), ('4425', 'Hombre'),
  ('4430', 'Mujer'), ('4434', 'Mujer'), ('4439', 'Mujer'), ('4440', 'Hombre'), ('4441', 'Mujer'), ('4444', 'Hombre'),
  ('4445', 'Hombre'), ('4447', 'Mujer'), ('4448', 'Mujer'), ('4449', 'Mujer'), ('4450', 'Hombre'), ('4452', 'Hombre'),
  ('4453', 'Hombre'), ('4455', 'Mujer'), ('4456', 'Mujer'), ('4457', 'Mujer'), ('4458', 'Mujer')
) AS v(numero, genero)
WHERE e.numero = v.numero;

-- Con el género cargado, los lockers ocupados de Producción y Mantenimiento que quedaron sin zona
-- (su corte era unisex o estaba vacío) toman la de su empleado. Si ese número ya existe en la zona
-- (o dos de ellos chocan entre sí), se quedan sin zona para revisarlos a mano: se ven en la fila del
-- empleado y, al escribirle otro número, el viejo pasa a Disponibles como "Sin zona".
WITH candidatos AS (
  SELECT
    l.id,
    l.numero,
    CASE e.genero WHEN 'Hombre' THEN 'Producción Hombres' WHEN 'Mujer' THEN 'Producción Mujeres' END AS zona
  FROM public.lockers l
  JOIN public.employees e ON e.id = l.employee_id
  WHERE l.zona IS NULL
    AND e.genero IS NOT NULL
    AND upper(translate(btrim(coalesce(e.departamento, '')), 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou')) IN ('PRODUCCION', 'MANTENIMIENTO')
),
sin_choque AS (
  SELECT c.id, c.zona, row_number() OVER (PARTITION BY c.zona, c.numero ORDER BY c.id) AS orden
  FROM candidatos c
  WHERE NOT EXISTS (SELECT 1 FROM public.lockers o WHERE o.zona = c.zona AND o.numero = c.numero)
)
UPDATE public.lockers l
SET zona = sin_choque.zona
FROM sin_choque
WHERE sin_choque.id = l.id
  AND sin_choque.orden = 1;
