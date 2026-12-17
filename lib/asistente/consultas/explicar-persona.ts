import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"
import { canAccessRoute, type AppRole } from "@/lib/constants/roles"
import { normalizarPeriodoDesempeno } from "@/lib/catalogo"
import { esElegibleParaPeriodo } from "@/lib/desempeno/elegibilidad"
import { HITOS_NUEVO_INGRESO, resolverHitoNuevoIngreso, type SeguimientoNuevoIngreso } from "@/lib/desempeno/hitos-nuevo-ingreso"
import { periodoVigenteParaEmpleado } from "@/lib/desempeno/periodo-empleado"
import { DESEMPENO } from "@/lib/desempeno/presentation"
import { getVentanaEntrega, leerRecepcionFisicos } from "@/lib/desempeno/ventana-entrega"
import { APROBADO_MIN, leerTodas, normalizar, type ToolDefinition } from "./base"
import { buscarCursos, cursosParecidos, palabrasClave } from "./cursos"
import { CUMPLIMIENTO_PATH, PLANTILLA_PATH } from "@/lib/workspace-paths"

/**
 * "¿Por qué…?" sobre una persona: por qué está (o no) pendiente de evaluación y por qué un curso
 * le sale pendiente. Usa las mismas reglas que las páginas, así que la respuesta coincide con lo
 * que se ve en Por evaluar, Cumplimiento y su ficha.
 */

interface Registro {
  id: string
  numero: string | null
  nombre: string
  puesto: string | null
  departamento: string | null
  fecha_ingreso: string | null
}

type NuevoIngreso = Registro & SeguimientoNuevoIngreso & { tipo_contrato: string | null; termino_contrato: string | null }

const COLUMNAS = "id, numero, nombre, puesto, departamento, fecha_ingreso"
const COLUMNAS_NUEVO = `${COLUMNAS}, tipo_contrato, termino_contrato, eval_1_fecha, eval_1_calificacion, eval_2_fecha, eval_2_calificacion, eval_3_fecha, eval_3_calificacion`

const fechaLarga = (iso: string | null) => {
  if (!iso) return "sin fecha"
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
}
const isoLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

/** Busca por número exacto o por parte del nombre en Plantilla y en Nuevo ingreso, sin armar filtros con texto libre. */
async function buscarPersona(supabase: SupabaseClient, consulta: string) {
  const esNumero = /^\d{1,6}$/.test(consulta)
  const patron = `%${consulta.replace(/[%_\\]/g, "")}%`
  const [plantilla, nuevos] = await Promise.all([
    (esNumero
      ? supabase.from("employees").select(COLUMNAS).eq("numero", consulta)
      : supabase.from("employees").select(COLUMNAS).ilike("nombre", patron)
    ).limit(6),
    (esNumero
      ? supabase.from("nuevo_ingreso").select(COLUMNAS_NUEVO).eq("numero", consulta)
      : supabase.from("nuevo_ingreso").select(COLUMNAS_NUEVO).ilike("nombre", patron)
    ).limit(6),
  ])
  if (plantilla.error) throw new Error(plantilla.error.message)
  // Sin permiso sobre Nuevo ingreso (RLS) se sigue solo con Plantilla.
  const enPlantilla = (plantilla.data ?? []) as Registro[]
  const enNuevo = nuevos.error ? [] : (nuevos.data ?? []) as NuevoIngreso[]

  const porNumero = new Map<string, { plantilla?: Registro; nuevo?: NuevoIngreso }>()
  for (const r of enPlantilla) porNumero.set(r.numero ?? r.id, { ...porNumero.get(r.numero ?? r.id), plantilla: r })
  for (const r of enNuevo) porNumero.set(r.numero ?? r.id, { ...porNumero.get(r.numero ?? r.id), nuevo: r })
  return [...porNumero.values()]
}

async function explicarEvaluacion(
  supabase: SupabaseClient,
  role: AppRole,
  persona: { plantilla?: Registro; nuevo?: NuevoIngreso },
) {
  const aPrueba = persona.nuevo && persona.nuevo.tipo_contrato !== "Indeterminado"
  const registro = (aPrueba ? persona.nuevo : persona.plantilla ?? persona.nuevo)!
  const numero = registro.numero
  const origen = aPrueba ? "nuevo_ingreso" : "planta"
  const recepcion = await leerRecepcionFisicos(supabase)
  const asignacion = periodoVigenteParaEmpleado(origen, registro.fecha_ingreso, recepcion)
  const semestre = asignacion.semestreActual
  const motivos: string[] = []

  if (aPrueba) {
    const hito = resolverHitoNuevoIngreso(persona.nuevo!)
    motivos.push("Está en contrato a prueba: no entra al semestral, se evalúa en sus hitos de 1er, 2.º y 3er mes.")
    if (hito.estado === "sin_pendientes") {
      motivos.push("Ya tiene calificados sus tres hitos, por eso no aparece en Por evaluar.")
    } else {
      const fecha = persona.nuevo![hito.hito.fecha]
      const cuando = fechaLarga(fecha)
      motivos.push(
        hito.estado === "disponible" ? `Su evaluación del ${hito.hito.etiqueta} está disponible ahora (fecha ${cuando}).`
        : hito.estado === "proximo" ? `Su siguiente evaluación es la del ${hito.hito.etiqueta}, el ${cuando}; aparece en Por evaluar cuando se abre su ventana.`
        : `La evaluación del ${hito.hito.etiqueta} venció el ${cuando} sin calificar${role === "admin" || role === "dev" ? "; se captura en Captura tardía" : ""}.`,
      )
    }
    return { modalidad: "Nuevo ingreso (30, 60 y 80 días)", hitos: HITOS_NUEVO_INGRESO.length, motivos }
  }

  const [evaluaciones, entregas] = numero
    ? await Promise.all([
      leerTodas<{ periodo: string | null; calificacion_final: number | null; evaluador_nombre: string | null }>(
        supabase, "evaluaciones_desempeno", "periodo, calificacion_final, evaluador_nombre",
        t => t.select("periodo, calificacion_final, evaluador_nombre").eq("numero_empleado", numero),
      ),
      leerTodas<{ entregada: boolean | null; fisico_entregado: boolean | null }>(
        supabase, "desempeno_entregas", "entregada, fisico_entregado",
        t => t.select("entregada, fisico_entregado").eq("numero_empleado", numero).eq("periodo", semestre),
      ),
    ])
    : [[], []]

  const objetivo = normalizarPeriodoDesempeno(semestre)
  const guardada = evaluaciones.find(e => e.periodo && normalizarPeriodoDesempeno(e.periodo) === objetivo)
  const entrega = entregas[0]
  const elegibilidad = esElegibleParaPeriodo(registro.fecha_ingreso, semestre)
  const ventana = getVentanaEntrega(semestre, recepcion)

  if (!numero) motivos.push("No tiene número de empleado: sin número no se le puede guardar una evaluación.")
  if (guardada) {
    const calif = typeof guardada.calificacion_final === "number" ? ` con ${guardada.calificacion_final}%` : ""
    const quien = guardada.evaluador_nombre ? `, la hizo ${guardada.evaluador_nombre}` : ""
    motivos.push(`Ya tiene guardada su evaluación de ${semestre}${calif}${quien}. Por eso ya no aparece como pendiente.`)
    if (!entrega?.fisico_entregado) motivos.push("Falta recibir su formato físico (se marca en Cumplimiento).")
  } else if (elegibilidad.reglaAplica && !elegibilidad.elegible) {
    motivos.push(
      registro.fecha_ingreso
        ? `No aplica en ${semestre}: ingresó el ${fechaLarga(registro.fecha_ingreso)} y para este semestre debía tener ingreso a más tardar el ${fechaLarga(elegibilidad.cutoff)} (${elegibilidad.motivo.toLowerCase()}).`
        : `No aplica en ${semestre}: le falta la fecha de ingreso en Plantilla.`,
    )
    if (asignacion.modo === "mensuales") motivos.push(`Mientras tanto se evalúa en la modalidad mensual (${asignacion.periodo}).`)
  } else if (entrega?.entregada) {
    motivos.push(`Tiene entrega manual registrada para ${semestre}: cuenta como entregada.`)
  } else {
    motivos.push(`Está pendiente de su evaluación de ${semestre}.`)
    if (ventana) {
      motivos.push(
        ventana.estado === "En curso"
          ? `La captura está abierta hasta el ${fechaLarga(isoLocal(ventana.fin))}.`
          : ventana.estado === "Próxima"
            ? `La captura semestral abre del ${fechaLarga(isoLocal(ventana.inicio))} al ${fechaLarga(isoLocal(ventana.fin))}; antes de eso no se puede guardar.`
            : `La ventana de captura cerró el ${fechaLarga(isoLocal(ventana.fin))}${role === "admin" || role === "dev" ? "; se captura en Captura tardía" : ""}.`,
      )
    }
  }
  return { modalidad: "Semestral", periodo: semestre, motivos }
}

async function explicarCursos(supabase: SupabaseClient, empleado: Registro, cursoBuscado: string) {
  const [cursos, departamentos, puestos, requeridosPorPuesto, tomados] = await Promise.all([
    leerTodas<{ id: string; name: string }>(supabase, "courses", "id, name"),
    leerTodas<{ id: string; name: string }>(supabase, "departments", "id, name"),
    leerTodas<{ id: string; name: string; department_id: string }>(supabase, "positions", "id, name, department_id"),
    leerTodas<{ position_id: string; course_id: string }>(supabase, "position_courses", "position_id, course_id"),
    leerTodas<{ course_id: string | null; raw_course_name: string | null; calificacion: number | null; fecha_aplicacion: string | null }>(
      supabase, "employee_courses", "course_id, raw_course_name, calificacion, fecha_aplicacion",
      t => t.select("course_id, raw_course_name, calificacion, fecha_aplicacion").eq("employee_id", empleado.id),
    ),
  ])

  const depto = departamentos.find(d => normalizar(d.name) === normalizar(empleado.departamento ?? ""))
  const puesto = depto && empleado.puesto
    ? puestos.find(p => p.department_id === depto.id && normalizar(p.name) === normalizar(empleado.puesto!))
    : undefined
  const requeridos = new Set(puesto ? requeridosPorPuesto.filter(r => r.position_id === puesto.id).map(r => r.course_id) : [])
  const nombreCurso = new Map(cursos.map(c => [c.id, c.name]))

  /** Mejor registro de un curso: aprobado si alguno llega a 7. */
  const registroDe = (cursoId: string) => {
    const filas = tomados.filter(t => t.course_id === cursoId)
    return filas.find(f => (f.calificacion ?? -1) >= APROBADO_MIN) ?? filas[0]
  }
  /** Registros con otro nombre que se parecen al curso (no quedaron ligados a él). */
  const parecidos = (curso: { id: string; name: string }) => {
    const claves = palabrasClave(curso.name).filter(t => t.length >= 4)
    if (!claves.length) return []
    return tomados.filter(t => t.course_id !== curso.id && t.raw_course_name &&
      claves.filter(k => normalizar(t.raw_course_name!).includes(k)).length >= Math.ceil(claves.length * 0.6))
  }

  const sinPuesto = !empleado.puesto ? "No tiene puesto en Plantilla"
    : !depto ? `Su departamento "${empleado.departamento ?? "sin departamento"}" no está en el catálogo`
    : !puesto ? `Su puesto "${empleado.puesto}" no existe en el catálogo de ${depto.name}`
    : null

  if (cursoBuscado) {
    const coincidencias = buscarCursos(cursos, cursoBuscado)
    if (!coincidencias.length) {
      return { error: `No encontré el curso "${cursoBuscado}".`, cursos_parecidos: cursosParecidos(cursos, cursoBuscado).map(c => c.name) }
    }
    if (coincidencias.length > 1) {
      return { aclarar: "Hay varios cursos con ese nombre; pide cuál.", cursos: coincidencias.slice(0, 6).map(c => c.name) }
    }
    const curso = coincidencias[0]
    const motivos: string[] = []
    if (sinPuesto) {
      motivos.push(`${sinPuesto}, así que no se le exige ningún curso: no cuenta en el cumplimiento.`)
    } else if (!requeridos.has(curso.id)) {
      motivos.push(`Su puesto (${puesto!.name}) no pide "${curso.name}": no le sale pendiente ni cuenta para su cumplimiento.`)
    }
    const registro = registroDe(curso.id)
    if (registro && (registro.calificacion ?? -1) >= APROBADO_MIN) {
      motivos.push(`Lo aprobó el ${fechaLarga(registro.fecha_aplicacion)} con ${registro.calificacion}.`)
    } else if (registro) {
      motivos.push(
        registro.calificacion === null
          ? `Lo tomó el ${fechaLarga(registro.fecha_aplicacion)} pero quedó sin calificación: cuenta como no aprobado.`
          : `Lo tomó el ${fechaLarga(registro.fecha_aplicacion)} con ${registro.calificacion}; con menos de ${APROBADO_MIN} sigue pendiente.`,
      )
    } else {
      const otros = parecidos(curso)
      motivos.push(otros.length
        ? `No tiene registro ligado a "${curso.name}", pero sí ${otros.map(o => `"${o.raw_course_name}" (${fechaLarga(o.fecha_aplicacion)})`).slice(0, 3).join(", ")}: se capturó con otro nombre y por eso sigue pendiente. Se corrige en Cargar cursos.`
        : `No tiene ningún registro de "${curso.name}".`)
    }
    return { curso: curso.name, requerido_por_su_puesto: requeridos.has(curso.id), motivos }
  }

  if (sinPuesto) return { motivos: [`${sinPuesto}, así que no se le exige ningún curso y no cuenta en el cumplimiento.`] }
  const pendientes = [...requeridos].flatMap(id => {
    const registro = registroDe(id)
    if (registro && (registro.calificacion ?? -1) >= APROBADO_MIN) return []
    return [{ curso: nombreCurso.get(id) ?? "Curso", estado: registro ? `no aprobado (${registro.calificacion ?? "sin calificación"})` : "sin tomar" }]
  })
  const sinLigar = tomados.filter(t => !t.course_id && t.raw_course_name).map(t => t.raw_course_name!)
  return {
    puesto: puesto!.name,
    cursos_requeridos: requeridos.size,
    aprobados: requeridos.size - pendientes.length,
    pendientes: pendientes.slice(0, 12),
    ...(sinLigar.length && { registros_sin_ligar: sinLigar.slice(0, 6), nota: "Estos registros no se ligaron a un curso del catálogo y no cuentan." }),
  }
}

export const explicarPersona: ToolDefinition = {
  declaration: {
    name: "explicar_persona",
    description:
      "Explica el porqué sobre UNA persona: por qué está o no pendiente de evaluación de desempeño (antigüedad del semestre, contrato a prueba y sus hitos, evaluación ya guardada, entrega manual, ventana de captura) y por qué un curso le sale pendiente (no lo pide su puesto, lo reprobó, quedó sin calificación o se capturó con otro nombre). Úsala con preguntas como \"¿por qué no aparece…?\", \"¿por qué le sale pendiente…?\".",
    parameters: {
      type: "OBJECT",
      properties: {
        consulta: { type: "STRING", description: "Número de empleado o parte de su nombre." },
        curso: { type: "STRING", description: "Curso por el que pregunta (opcional). Sin curso, resume sus cursos pendientes." },
        tema: {
          type: "STRING",
          enum: ["evaluacion", "cursos", "ambos"],
          description: "Qué explicar. Por defecto, lo que corresponda a la pregunta; si hay curso, cursos.",
        },
      },
      required: ["consulta"],
    },
  },
  allowed: role => canAccessRoute(role, PLANTILLA_PATH) || canAccessRoute(role, DESEMPENO.routes.home),
  execute: async (args, { supabase, role }) => {
    const consulta = typeof args.consulta === "string" ? args.consulta.trim() : ""
    if (!consulta) return { error: "Indica el número o el nombre de la persona." }
    const curso = typeof args.curso === "string" ? args.curso.trim() : ""
    const tema = args.tema === "evaluacion" || args.tema === "cursos" ? args.tema : curso ? "cursos" : "ambos"

    const personas = await buscarPersona(supabase, consulta)
    if (!personas.length) return { mensaje: `No encontré a nadie con "${consulta}" en Plantilla ni en Nuevo ingreso.` }
    if (personas.length > 1) {
      return {
        mensaje: "Hay varias coincidencias; pide el número exacto.",
        coincidencias: personas.slice(0, 6).map(p => {
          const r = (p.plantilla ?? p.nuevo)!
          return { numero: r.numero, nombre: r.nombre, puesto: r.puesto, departamento: r.departamento }
        }),
      }
    }

    const persona = personas[0]
    const r = (persona.plantilla ?? persona.nuevo)!
    const verEvaluacion = tema !== "cursos" && (canAccessRoute(role, DESEMPENO.routes.home) || canAccessRoute(role, CUMPLIMIENTO_PATH))
    const verCursos = tema !== "evaluacion" && canAccessRoute(role, PLANTILLA_PATH)

    const [evaluacion, cursos] = await Promise.all([
      verEvaluacion ? explicarEvaluacion(supabase, role, persona) : null,
      verCursos
        ? persona.plantilla
          ? explicarCursos(supabase, persona.plantilla, curso)
          : { motivos: ["Solo está en Nuevo ingreso, no en Plantilla: sus cursos se registran cuando esté en Plantilla."] }
        : null,
    ])

    return {
      empleado: { numero: r.numero, nombre: r.nombre, puesto: r.puesto, departamento: r.departamento, fecha_ingreso: r.fecha_ingreso, en_plantilla: Boolean(persona.plantilla) },
      ...(evaluacion && { evaluacion }),
      ...(cursos && { cursos }),
      instruccion: "Responde con el porqué en 1 a 3 frases, usando los motivos tal cual; no inventes otras causas.",
    }
  },
}
