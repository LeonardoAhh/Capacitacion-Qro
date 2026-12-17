import "server-only"

import { ROLE_POLICIES } from "@/lib/constants/roles"
import { agregarAccion, fechaHoyIso, leerTodas, normalizar, type ToolDefinition } from "./base"
import { PLANTILLA_PATH } from "@/lib/workspace-paths"

/**
 * Revisión de datos antes de sacar reportes: lo que hace que una persona no cuente donde debería
 * (sin departamento o puesto de catálogo, sin fecha de ingreso), puestos sin cursos, contratos a
 * prueba ya vencidos, nuevos ingresos que no llegaron a Plantilla y cursos capturados sin ligar.
 * Cada hallazgo dice qué hacer y dónde.
 */

const EJEMPLOS = 5

interface Hallazgo {
  revision: string
  total: number
  efecto: string
  que_hacer: string
  donde: { label: string; href: string }
  ejemplos: string[]
}

const persona = (e: { numero: string | null; nombre: string }) => `${e.nombre}${e.numero ? ` (#${e.numero})` : ""}`

export const revisarDatos: ToolDefinition = {
  declaration: {
    name: "revisar_datos",
    description:
      "Revisión de calidad de datos de Plantilla y Capacitación: personas sin departamento o con puesto fuera del catálogo, sin fecha de ingreso, puestos sin cursos requeridos, contratos a prueba vencidos que siguen \"A prueba\", nuevos ingresos que no están en Plantilla y registros de cursos sin ligar al catálogo. Da el total, el efecto, qué hacer y ejemplos. Úsala cuando pidan revisar o limpiar datos, o antes de un reporte.",
    parameters: {
      type: "OBJECT",
      properties: {
        departamento: { type: "STRING", description: "Departamento opcional para acotar la revisión de personas." },
      },
    },
  },
  // Solo quien puede corregirlo: la revisión sin poder editar sería una lista sin salida.
  allowed: role => ROLE_POLICIES[role].canEdit,
  execute: async (args, ctx) => {
    const { supabase } = ctx
    const depFiltro = typeof args.departamento === "string" ? normalizar(args.departamento) : ""

    const [empleados, nuevos, departamentos, puestos, requeridos, sinLigar] = await Promise.all([
      leerTodas<{ numero: string | null; nombre: string; puesto: string | null; departamento: string | null; fecha_ingreso: string | null }>(
        supabase, "employees", "numero, nombre, puesto, departamento, fecha_ingreso",
      ),
      leerTodas<{ numero: string | null; nombre: string; departamento: string | null; tipo_contrato: string | null; termino_contrato: string | null }>(
        supabase, "nuevo_ingreso", "numero, nombre, departamento, tipo_contrato, termino_contrato",
      ),
      leerTodas<{ id: string; name: string }>(supabase, "departments", "id, name"),
      leerTodas<{ id: string; name: string; department_id: string; activo: boolean | null }>(supabase, "positions", "id, name, department_id, activo"),
      leerTodas<{ position_id: string }>(supabase, "position_courses", "position_id"),
      leerTodas<{ raw_course_name: string | null }>(
        supabase, "employee_courses", "raw_course_name",
        t => t.select("raw_course_name").is("course_id", null),
      ),
    ])

    const deptoPorClave = new Map(departamentos.map(d => [normalizar(d.name), d]))
    const enAlcance = (depto: string | null) => !depFiltro || normalizar(depto ?? "").includes(depFiltro)
    const personas = empleados.filter(e => enAlcance(e.departamento))

    const sinDepto = personas.filter(e => !e.departamento?.trim() || !deptoPorClave.has(normalizar(e.departamento)))
    const puestoFuera = personas.filter(e => {
      const depto = e.departamento ? deptoPorClave.get(normalizar(e.departamento)) : undefined
      if (!depto) return false
      return !e.puesto?.trim() || !puestos.some(p => p.department_id === depto.id && normalizar(p.name) === normalizar(e.puesto!))
    })
    const sinIngreso = personas.filter(e => !e.fecha_ingreso)

    const conCursos = new Set(requeridos.map(r => r.position_id))
    const deptoPorId = new Map(departamentos.map(d => [d.id, d.name]))
    const puestosSinCursos = puestos.filter(p =>
      p.activo !== false && !conCursos.has(p.id) && enAlcance(deptoPorId.get(p.department_id) ?? null))

    const hoy = fechaHoyIso()
    const nuevosEnAlcance = nuevos.filter(n => enAlcance(n.departamento))
    const pruebaVencida = nuevosEnAlcance.filter(n => n.tipo_contrato === "A prueba" && n.termino_contrato && n.termino_contrato < hoy)
    const numerosPlantilla = new Set(empleados.map(e => e.numero).filter(Boolean))
    const fueraDePlantilla = nuevosEnAlcance.filter(n => n.numero && !numerosPlantilla.has(n.numero))

    const nombresSinLigar = new Map<string, number>()
    for (const r of sinLigar) {
      const nombre = r.raw_course_name?.trim()
      if (nombre) nombresSinLigar.set(nombre, (nombresSinLigar.get(nombre) ?? 0) + 1)
    }

    const PLANTILLA = { label: "Abrir Plantilla", href: PLANTILLA_PATH }
    const hallazgos: Hallazgo[] = [
      {
        revision: "Sin departamento de catálogo",
        total: sinDepto.length,
        efecto: "No cuentan en el cumplimiento por departamento ni en sus cursos requeridos.",
        que_hacer: "Asignarles un departamento del catálogo en su ficha.",
        donde: PLANTILLA,
        ejemplos: sinDepto.slice(0, EJEMPLOS).map(e => `${persona(e)}: "${e.departamento ?? "vacío"}"`),
      },
      {
        revision: "Puesto fuera del catálogo de su departamento",
        total: puestoFuera.length,
        efecto: "No se les exige ningún curso, así que su cumplimiento no se mide.",
        que_hacer: "Corregir el puesto en su ficha o darlo de alta en Puestos.",
        donde: { label: "Ver Puestos", href: `${PLANTILLA_PATH}?seccion=puestos` },
        ejemplos: puestoFuera.slice(0, EJEMPLOS).map(e => `${persona(e)}: "${e.puesto ?? "vacío"}" en ${e.departamento}`),
      },
      {
        revision: "Sin fecha de ingreso",
        total: sinIngreso.length,
        efecto: "Quedan como \"No aplica\" en la evaluación semestral.",
        que_hacer: "Capturar su fecha de ingreso en su ficha.",
        donde: PLANTILLA,
        ejemplos: sinIngreso.slice(0, EJEMPLOS).map(persona),
      },
      {
        revision: "Puestos activos sin cursos requeridos",
        total: puestosSinCursos.length,
        efecto: "Quien tiene ese puesto aparece con 0 cursos pendientes aunque no se haya capacitado.",
        que_hacer: "Asignar sus cursos en Puestos, o desactivar el puesto si ya no se usa.",
        donde: { label: "Ver Puestos", href: `${PLANTILLA_PATH}?seccion=puestos` },
        ejemplos: puestosSinCursos.slice(0, EJEMPLOS).map(p => `${p.name} (${deptoPorId.get(p.department_id) ?? "sin departamento"})`),
      },
      {
        revision: "Contratos a prueba vencidos",
        total: pruebaVencida.length,
        efecto: "Siguen como \"A prueba\" después de su fin de contrato: no entran al semestral.",
        que_hacer: "Cambiar el contrato a Indeterminado o registrar la baja.",
        donde: { label: "Ver contratos en Plantilla", href: PLANTILLA_PATH },
        ejemplos: pruebaVencida.slice(0, EJEMPLOS).map(n => `${persona(n)}: venció el ${n.termino_contrato}`),
      },
      {
        revision: "Nuevos ingresos que no están en Plantilla",
        total: fueraDePlantilla.length,
        efecto: "No aparecen en Plantilla, en cursos ni en reportes de personal.",
        que_hacer: "Revisar si el número cambió o darlos de alta en Plantilla.",
        donde: PLANTILLA,
        ejemplos: fueraDePlantilla.slice(0, EJEMPLOS).map(persona),
      },
      // Los registros sin ligar no tienen departamento: solo se revisan en toda la plantilla.
      ...(depFiltro ? [] : [{
        revision: "Registros de cursos sin ligar al catálogo",
        total: sinLigar.length,
        efecto: "Se capturaron con un nombre que no coincide con ningún curso: no cuentan como tomados.",
        que_hacer: "Corregir el nombre o agregarlo como alias del curso al cargar.",
        donde: { label: "Abrir Cargar cursos", href: `${PLANTILLA_PATH}?seccion=cargar-cursos` },
        ejemplos: [...nombresSinLigar].sort((a, b) => b[1] - a[1]).slice(0, EJEMPLOS).map(([nombre, n]) => `"${nombre}" (${n})`),
      }]),
    ]

    const conProblemas = hallazgos.filter(h => h.total > 0).sort((a, b) => b.total - a.total)
    for (const h of conProblemas.slice(0, 2)) agregarAccion(ctx, h.donde.label, h.donde.href)

    return {
      alcance: depFiltro ? args.departamento : "Toda la plantilla",
      personas_revisadas: personas.length,
      sin_problemas: conProblemas.length === 0,
      hallazgos: conProblemas.map(({ donde, ...h }) => ({ ...h, donde: donde.label })),
      revisiones_sin_problemas: hallazgos.filter(h => h.total === 0).map(h => h.revision),
      instruccion: "Empieza por lo que más afecta. Si hay 3 o más hallazgos, usa una tabla corta (revisión, total, qué hacer).",
    }
  },
}
