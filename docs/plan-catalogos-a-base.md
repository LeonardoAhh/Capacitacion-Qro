# Plan: catálogos de la organización a la base de datos

Plan para mover a Supabase los catálogos que hoy están escritos en `lib/catalogos/`. Está pensado
para que otra sesión de IA lo ejecute por fases. Antes de empezar, lee `CLAUDE.md`, `AGENTS.md` y
`design.md` del proyecto (ViñoPlastic: Next.js 16, React 19, Tailwind v4, Supabase).

## Reglas de trabajo con el dueño del proyecto

- **Consultar antes de decidir.** Si algo no está definido aquí, pregunta; no inventes.
- **Él valida los cambios:** sin pruebas extensas, sin archivos de prueba y sin abrir localhost.
- Valida con `npx tsc --noEmit -p .` y `npx eslint <archivos>`.
- Reutiliza las primitivas de `components/ui/*`, sin duplicados. Los ajustes visuales van en la
  primitiva, nunca como parche por vista.
- Comentarios y textos de interfaz en español, en palabras sencillas.
- Cada fase en su propio cambio. No hagas commit sin que lo pida.
- Nunca borres datos de producción por tu cuenta: los scripts empiezan en simulación y él los aplica.

## Decisión tomada (2026-12-03)

**Jefes y evaluadores se ligan por número de empleado** (`numero_empleado`, texto, contra
`employees.numero`). El nombre se lee del empleado. Hoy en el código son nombres en MAYÚSCULAS, y
algunos están en otro orden (nombre antes que apellidos), así que la fase 2 debe reportar los que no
crucen con un empleado.

Fase 1 hecha en `supabase/migrations/202612031000_catalogos_organizacion.sql`.
Excepción: quien no está en Plantilla (personal de otra planta) se guarda por `nombre`; cada fila
lleva número o nombre, nunca ambos (`202612031100_catalogos_nombre_respaldo.sql`). Las fases 3 y 4
deben leer el nombre del empleado cuando hay número y, si no, este nombre.

Fase 2 hecha en `scripts/catalogos-a-base.mjs` y aplicada.

Fase 3 hecha:
- `lib/catalogos/organizacion-base.ts`: `cargarCatalogoOrganizacional()` (copia compartida 5 min),
  `invalidarCatalogoOrganizacional()` (descarta la copia y avisa con `CATALOGO_ORGANIZACIONAL_EVENT`)
  y el tipo `CatalogoOrganizacional`.
- `lib/hooks/useCatalogoOrganizacional.ts`: `{ catalogo, loading, error, recargar }`.
- `getDepartamentoByPuesto`, `getTipoDesempenoByPuesto`, `responsablesDnc` y
  `crearBorradorEvaluacion` aceptan el catálogo como último parámetro opcional; sin él usan las
  constantes de hoy. La fase 4 se lo pasa en cada llamada y la fase 6 lo vuelve obligatorio.
- Crear, editar y borrar puestos (`useCapacitacion.ts`) ya invalidan la copia.

Fase 4 hecha. "SEGURIDAD E HIGIENE" se crea en la base con su jefa por nombre
(`202612031200_departamento_seguridad_higiene.sql`). El recorrido en el teléfono
(`walk-capture/area-filter.tsx`, `capture-sheet.tsx`) se queda con `FINDING_DEPARTMENTS` en el
código (decisión 2026-12-03): la captura funciona sin conexión. En la fase 6, al borrar
`JEFES_DE_AREA_POR_DEPARTAMENTO`, `FINDING_DEPARTMENTS` pasa a ser su propia lista fija de áreas.
- `MultiSelect` también tiene `loading`.
- `SelectTrigger` tiene `loading` (Spinner en lugar de la flecha, no abre).
- Los departamentos se buscan sin acentos (`departamentoEn`) y los objetivos por puesto también
  (`objetivosDePuesto`).

**Fase 5 (decisión 2026-12-03):** las pantallas de mantenimiento no van en Plantilla ni en Desempeño.
Van en una página nueva, solo para dev, con acceso desde Ajustes › Avanzado
(`components/content/settings/DeveloperSettings.tsx`, junto a "Asignar evaluadores").

Fase 5 hecha:
- Plantilla › Puestos: campo "Tipo de evaluación" en el modal (alta y autoguardado). Lo editan los
  mismos roles que hoy editan puestos (decisión 2026-12-03).
- Página `/catalogos` (`components/content/catalogos/`), solo rol dev, enlazada desde Ajustes ›
  Avanzado › Organización: apartados Departamentos (nombre, áreas y jefes) y Evaluadores (grupos,
  a quién evalúan y evaluadores con su puesto). Datos en `lib/catalogos/administrar.ts`.
- Se elimina lo que no se usa (sin interruptor de activo, decisión 2026-12-03).
- Renombrar departamento o área: funciones `renombrar_departamento` y `renombrar_area`
  (`202612031300_catalogos_renombrar.sql`), en una sola transacción.

Fase 6 hecha: en `lib/catalogos/` ya no hay departamentos, áreas, puestos, jefes ni evaluadores;
quedan `TURNOS`, `ESCOLARIDAD`, lo de cursos y las palabras clave del tipo de evaluación (respaldo).
`FINDING_DEPARTMENTS` es una lista fija. Se borró `scripts/catalogos-a-base.mjs` (ya aplicado).
`design.md`, `AGENTS.md` y Novedades actualizados. Plan terminado.

## Estado actual

`departments` y `positions` ya existen (`supabase/migrations/003_capacitacion.sql`):

```sql
departments (id uuid pk, name text unique, created_at)
positions   (id uuid pk, name text, department_id uuid fk → departments on delete cascade, created_at, unique(name, department_id))
position_courses (position_id fk → positions on delete cascade, course_id, order_index)
-- La DNC referencia positions con ON DELETE RESTRICT (202611182000_dnc_anual.sql).
```

Se administran en Plantilla › Puestos (`components/content/cap-positions-tab.tsx`,
`cap-new-position-dialog.tsx`; editar con autoguardado y eliminar dentro del modal). Las funciones
están en `lib/hooks/useCapacitacion.ts`: `createPosition`, `updatePosition` (el renombre actualiza
en cascada `employees.puesto`, `nuevo_ingreso.puesto` y `reglas_promocion.puesto`) y
`deletePosition` (bloqueado si hay empleados con el puesto).

**Importante:** los empleados guardan `departamento`, `area` y `puesto` como **texto**, no como
referencia. Cualquier renombre necesita cascada, igual que `updatePosition`.

### Catálogos en código y quién los usa

| Export (`lib/catalogos/…`, reexportado en `lib/catalogo.ts`) | Contenido | Se usa en |
|---|---|---|
| `CATALOGO_ORGANIZACIONAL` (`organizacion.ts`) | Departamento → `{ areas[], puestos[] }` | `components/content/employee-edit-fields.tsx`, `cap-historial-tab.tsx` (filtro), `examenes.tsx`, `reglas-examen.tsx`, `desempeno/use-evaluator-assignments.ts`, `desempeno/use-objectives-catalog.ts` |
| `DEPARTAMENTO_SIN_ASIGNAR`, `getDepartamentoByPuesto`, `normalizeDepartamento` | Ayudantes sobre el catálogo | `lib/desempeno/evaluadores.ts` |
| `JEFES_DE_AREA_POR_DEPARTAMENTO` (`personal.ts`) | Departamento → nombres de jefes | `employee-edit-fields.tsx`, `safety-home/finding-constraints.ts` (responsables de hallazgos), `lib/dnc.ts`, `lib/hooks/useRecontratacion.ts` |
| `DEPARTAMENTOS_EVALUADORES` (`personal.ts`) | Grupo → nombres de evaluadores | `lib/desempeno/evaluadores.ts` |
| `DEPARTAMENTO_POR_GRUPO_EVALUADOR` (`personal.ts`) | Grupo → departamento (o null = general) | `lib/desempeno/evaluadores.ts` |
| `EVALUADORES_PUESTO` (`personal.ts`) | Evaluador → su puesto (se guarda en la evaluación) | `desempeno/use-evaluation-form.ts`, `desempeno/use-evaluation-search.ts` |
| `EVALUADORES_DESEMPENO` (`personal.ts`) | Lista de evaluadores | Sin uso: se puede borrar |
| `TIPO_DESEMPENO_POR_PUESTO`, `getTipoDesempenoByPuesto` (`desempeno.ts`) | Palabras clave que deciden si un puesto es operativo o jefe | `desempeno/use-objectives-catalog.ts`, `lib/desempeno/crear-borrador.ts`, `lib/hooks/useDesempeno.ts` |
| `DEPARTAMENTOS` | Lista de departamentos | `examenes.tsx`, `reglas-examen.tsx` |
| `TURNOS`, `ESCOLARIDAD` (`personal.ts`) | Listas fijas | `employee-edit-fields.tsx`, `cap-historial-tab.tsx`. **Se quedan en el código.** |
| `TIPOS_CURSOS`, `CURSOS_POR_TIPO`, `getTipoCursoByName` (`cursos.ts`) | Tipo de curso por nombre | `lib/capacitacion/matriz-pdf.ts`. **Fuera de este plan.** |

## Fase 1: Tablas (migración nueva en `supabase/migrations/`)

- **`departments`**: agregar `activo boolean not null default true`.
- **`areas`** (nueva): `id uuid pk`, `department_id uuid fk → departments on delete cascade`, `name text`, `activo bool default true`, `unique(department_id, name)`.
- **`positions`**: agregar `tipo_desempeno text` con los valores de `TIPO_DESEMPENO_POR_PUESTO` (llaves del objeto en `lib/catalogos/desempeno.ts`), y `activo bool default true`.
- **`department_heads`** (nueva): `department_id fk`, más `numero_empleado` (o `nombre`, según la decisión pendiente), `unique(department_id, …)`.
- **`evaluator_groups`** (nueva): `id`, `name unique`, `department_id fk null` (null = grupo general, como Dirección o Gerencia), `orden int`.
- **`evaluators`** (nueva): `id`, `group_id fk → evaluator_groups on delete cascade`, `numero_empleado` (o `nombre`), `puesto text` (lo que hoy da `EVALUADORES_PUESTO`), `activo bool`.
- **RLS:** lectura para usuarios autenticados; escritura solo para roles que editan en Capacitación (dev, admin, analista). Copia el patrón de RLS de las migraciones existentes.

## Fase 2: Pasar los datos actuales

- Script en `scripts/` (mismo estilo que `scripts/comprimir-fotos-safety.mjs`: `dotenv` +
  `SUPABASE_SERVICE_ROLE_KEY`, simulación por defecto y `--aplicar` para escribir).
- Lee los catálogos de `lib/catalogos/` y muestra las diferencias con la base: departamentos o
  puestos que faltan o que tienen otro nombre, y jefes o evaluadores que no coinciden con un
  empleado (si se liga por número).
- Con `--aplicar`, inserta lo que falta. Es idempotente: no duplica y no borra nada.
- El dueño revisa la simulación antes de aplicar.

## Fase 3: Una sola forma de leer los catálogos

- Hook `useCatalogoOrganizacional()` en `lib/hooks/`: descarga todo una vez, guarda en caché por
  sesión unos minutos (como `usePromociones`) y entrega las **mismas formas que hoy**
  (`CatalogoJerarquia`, jefes por departamento, grupos de evaluadores, puesto de cada evaluador), para
  que los cambios en cada pantalla sean mínimos.
- `getDepartamentoByPuesto` y `getTipoDesempenoByPuesto` reciben el catálogo descargado como
  parámetro. El tipo de desempeño sale de `positions.tipo_desempeno`; las palabras clave quedan solo
  como respaldo si un puesto no lo tiene.
- Lo que corre fuera de una pantalla (`lib/dnc.ts`, `lib/desempeno/crear-borrador.ts`) lee directo
  de Supabase.
- Al crear, editar o borrar en las pantallas de administración, se invalida la caché (patrón de
  eventos en `window`, como `PUESTO_CURSOS_EVENT` en `useCapacitacion.ts`).

## Fase 4: Migrar las pantallas

- Cambia cada archivo de la tabla de arriba para usar el hook de la fase 3.
- Mientras carga, los selects muestran su estado de carga (primitivas existentes).
- En pantalla, los nombres se muestran con `nombrePropio()` (`lib/texto/nombre-propio.ts`); los
  valores y comparaciones usan el texto guardado.

## Fase 5: Pantallas para mantenerlos

Usa el diseño de Puestos (tabla, menú ⋮ con Editar, modal con autoguardado y Eliminar dentro del
modal, como en Plantilla):

- **Plantilla › Puestos:** agregar el campo "Tipo de evaluación" del puesto.
- **Plantilla › Departamentos** (apartado nuevo en `SECCIONES` de `components/content/capacitacion.tsx`): departamentos, sus áreas y sus jefes.
- **Desempeño › Evaluadores:** grupos y evaluadores con su puesto.
- Renombrar un departamento o área actualiza en cascada `employees` y `nuevo_ingreso`, igual que
  `updatePosition`. No se puede borrar lo que algún empleado usa.

## Fase 6: Limpieza

- Borra de `lib/catalogos/` lo que ya vive en la base; conserva `TURNOS`, `ESCOLARIDAD` y lo de
  cursos.
- Actualiza `design.md` y `AGENTS.md` con las pantallas nuevas y la regla "los catálogos de la
  organización viven en la base".
- Agrega una entrada a Novedades (`lib/changelog.ts`) en lenguaje sencillo.

## Riesgos

- Los empleados guardan texto: todo renombre necesita cascada.
- Las evaluaciones ya hechas guardan el nombre y el puesto del evaluador como texto; no se modifican.
- Hoy las pantallas leen los catálogos al instante. Con la base habrá una pequeña carga la primera
  vez.
- Tablas ligadas a puestos con `ON DELETE RESTRICT` (DNC): respeta los bloqueos y explica el motivo
  al usuario.
