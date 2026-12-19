import "server-only"

import { canAccessRoute, ROLE_POLICIES, type AppRole } from "@/lib/constants/roles"
import { getNextBirthday } from "@/lib/cumpleanos"
import { DESEMPENO } from "@/lib/desempeno/presentation"
import { KANBAN_COLUMNAS, type KanbanEstado, type KanbanPrioridad } from "@/lib/kanban"
import { SAFETY_HOME_PATH } from "@/lib/navigation"
import {
  HR_BIRTHDAYS_PATH,
  HR_EMPLOYEES_PATH,
  PLANTILLA_PATH,
  RECRUITMENT_ACTIVITIES_PATH,
  RECRUITMENT_CANDIDATES_PATH,
  TRAINING_WORKSPACE_PATH,
} from "@/lib/workspace-paths"
import {
  agregarAccion,
  APROBADO_MIN,
  fechaHoyIso,
  leerTodas,
  normalizar,
  sumarDiasIso,
  type ToolDefinition,
} from "./base"
import { buscarCursos, cursosParecidos } from "./cursos"

const PLAZO_DIAS: Record<string, number> = {
  "correccion inmediata": 0,
  "1 semana": 7,
  "15 dias": 15,
}

const ESTADO_LABEL: Record<KanbanEstado, string> = Object.fromEntries(
  KANBAN_COLUMNAS.map(c => [c.estado, c.label]),
) as Record<KanbanEstado, string>

const PRIORIDAD_LABEL: Record<KanbanPrioridad, string> = {
  alta: "Alta",
  media: "Media",
  baja: "Baja",
}

const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "")

/** Calcula el mes anterior en formato YYYY-MM. */
function mesAnteriorIso(ym: string): string {
  const [y, m] = ym.split("-").map(Number)
  const fecha = new Date(Date.UTC(y, m - 2, 1))
  return `${fecha.getUTCFullYear()}-${String(fecha.getUTCMonth() + 1).padStart(2, "0")}`
}

/** Rango [desde, hasta] (YYYY-MM-DD) de un mes YYYY-MM. */
function rangoMes(ym: string): { desde: string; hasta: string } {
  const [y, m] = ym.split("-").map(Number)
  const ultimoDia = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return {
    desde: `${ym}-01`,
    hasta: `${ym}-${String(ultimoDia).padStart(2, "0")}`,
  }
}

const ES_MES = /^\d{4}-\d{2}$/
const ES_FECHA = /^\d{4}-\d{2}-\d{2}$/

const resumenMiDia: ToolDefinition = {
  declaration: {
    name: "resumen_mi_dia",
    description:
      "Briefing diario consolidado en una sola consulta: tarjetas Kanban asignadas al usuario (vencidas y próximas), contratos a prueba por vencer, evaluaciones vencidas, hallazgos vencidos de Safe Walk, cumpleaños de hoy/próximos, entrevistas de hoy y ausencias por autorizar (según el rol). Úsala cuando pidan 'resumen de mi día', 'qué tengo pendiente hoy', 'briefing' o 'qué urge hoy'.",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  allowed: () => true,
  execute: async (_args, ctx) => {
    const hoyIso = fechaHoyIso()
    const en7Dias = sumarDiasIso(hoyIso, 7)
    const ahora = new Date()

    const vePlantilla = canAccessRoute(ctx.role, HR_EMPLOYEES_PATH) || canAccessRoute(ctx.role, PLANTILLA_PATH)
    const veEvals = vePlantilla || canAccessRoute(ctx.role, DESEMPENO.routes.pending)
    const veSeguridad = canAccessRoute(ctx.role, SAFETY_HOME_PATH)
    const veKanban = canAccessRoute(ctx.role, TRAINING_WORKSPACE_PATH) || canAccessRoute(ctx.role, RECRUITMENT_ACTIVITIES_PATH)
    const veCumple = canAccessRoute(ctx.role, HR_BIRTHDAYS_PATH)
    const veCandidatos = canAccessRoute(ctx.role, RECRUITMENT_CANDIDATES_PATH)
    const esDev = ctx.role === "dev"

    const [empleados, ingresos, hallazgos, tarjetas, entrevistas, ausenciasPend] = await Promise.all([
      vePlantilla || veEvals || veCumple
        ? leerTodas<{ numero: string | null; nombre: string; fecha_nacimiento: string | null }>(
            ctx.supabase,
            "employees",
            "numero, nombre, fecha_nacimiento",
          )
        : Promise.resolve([]),
      vePlantilla || veEvals
        ? leerTodas<{
            numero: string | null
            nombre: string | null
            tipo_contrato: string | null
            termino_contrato: string | null
            eval_1_fecha: string | null
            eval_1_calificacion: number | null
            eval_2_fecha: string | null
            eval_2_calificacion: number | null
            eval_3_fecha: string | null
            eval_3_calificacion: number | null
          }>(
            ctx.supabase,
            "nuevo_ingreso",
            "numero, nombre, tipo_contrato, termino_contrato, eval_1_fecha, eval_1_calificacion, eval_2_fecha, eval_2_calificacion, eval_3_fecha, eval_3_calificacion",
          )
        : Promise.resolve([]),
      veSeguridad
        ? leerTodas<{ title: string; status: string | null; deadline: string | null; finding_date: string | null }>(
            ctx.supabase,
            "safety_findings",
            "title, status, deadline, finding_date",
            q => q.select("title, status, deadline, finding_date").neq("status", "Cerrado"),
          )
        : Promise.resolve([]),
      veKanban
        ? leerTodas<{
            tablero: string | null
            titulo: string
            estado: string
            prioridad: string
            fecha_limite: string | null
            responsable_id: string | null
            colaboradores: string[] | null
          }>(
            ctx.supabase,
            "kanban_tarjetas",
            "tablero, titulo, estado, prioridad, fecha_limite, responsable_id, colaboradores",
            q => q.select("tablero, titulo, estado, prioridad, fecha_limite, responsable_id, colaboradores").neq("estado", "concluido"),
          )
        : Promise.resolve([]),
      veCandidatos
        ? leerTodas<{ nombre: string; puesto: string | null; fecha_cita: string | null; etapa: string }>(
            ctx.supabase,
            "candidatos",
            "nombre, puesto, fecha_cita, etapa",
            q => q.select("nombre, puesto, fecha_cita, etapa").eq("etapa", "entrevista").eq("fecha_cita", hoyIso),
          )
        : Promise.resolve([]),
      esDev
        ? leerTodas<{ tipo: string; inicio: string; fin: string; estado: string }>(
            ctx.supabase,
            "ausencias",
            "tipo, inicio, fin, estado",
            q => q.select("tipo, inicio, fin, estado").eq("estado", "pendiente"),
          )
        : Promise.resolve([]),
    ])

    const activos = new Set(empleados.flatMap(e => (e.numero ? [e.numero] : [])))
    const contratosPorVencer: Array<{ numero: string | null; nombre: string | null; vence: string }> = []
    let evalsVencidas = 0
    for (const row of ingresos) {
      if (row.tipo_contrato === "Indeterminado") continue
      if (row.numero && !activos.has(row.numero)) continue
      if (vePlantilla && row.termino_contrato && row.termino_contrato <= en7Dias) {
        contratosPorVencer.push({ numero: row.numero, nombre: row.nombre, vence: row.termino_contrato })
      }
      if (veEvals) {
        if (row.eval_1_calificacion == null && row.eval_1_fecha && row.eval_1_fecha < hoyIso) evalsVencidas += 1
        if (row.eval_2_calificacion == null && row.eval_2_fecha && row.eval_2_fecha < hoyIso) evalsVencidas += 1
        if (row.eval_3_calificacion == null && row.eval_3_fecha && row.eval_3_fecha < hoyIso) evalsVencidas += 1
      }
    }
    contratosPorVencer.sort((a, b) => a.vence.localeCompare(b.vence))

    const hallazgosVencidos: Array<{ titulo: string; limite: string }> = []
    for (const f of hallazgos) {
      if (!f.finding_date || !f.deadline) continue
      const dias = PLAZO_DIAS[normalizar(f.deadline)]
      if (dias === undefined) continue
      const limite = sumarDiasIso(f.finding_date, dias)
      if (limite < hoyIso) hallazgosVencidos.push({ titulo: f.title, limite })
    }

    const misTarjetas = tarjetas.filter(
      k => k.responsable_id === ctx.userId || (k.colaboradores ?? []).includes(ctx.userId),
    )
    const tarjetasVencidas = misTarjetas
      .filter(k => k.fecha_limite && k.fecha_limite < hoyIso)
      .slice(0, 6)
      .map(k => ({ titulo: k.titulo, fecha_limite: k.fecha_limite, prioridad: k.prioridad }))
    const tarjetasProximas = misTarjetas
      .filter(k => k.fecha_limite && k.fecha_limite >= hoyIso && k.fecha_limite <= en7Dias)
      .slice(0, 6)
      .map(k => ({ titulo: k.titulo, fecha_limite: k.fecha_limite, prioridad: k.prioridad }))

    const cumpleanios: Array<{ nombre: string; dias: number }> = []
    if (veCumple) {
      for (const e of empleados) {
        if (!e.fecha_nacimiento) continue
        const next = getNextBirthday(e.fecha_nacimiento, ahora)
        if (next && next.diasParaCumpleanios <= 3) {
          cumpleanios.push({ nombre: e.nombre, dias: next.diasParaCumpleanios })
        }
      }
      cumpleanios.sort((a, b) => a.dias - b.dias)
    }

    if (tarjetasVencidas.length || tarjetasProximas.length) {
      agregarAccion(ctx, "Abrir Kanban", TRAINING_WORKSPACE_PATH)
    }
    if (hallazgosVencidos.length) agregarAccion(ctx, "Abrir Safe Walk", SAFETY_HOME_PATH)
    if (entrevistas.length) agregarAccion(ctx, "Abrir Candidatos", RECRUITMENT_CANDIDATES_PATH)

    return {
      fecha: hoyIso,
      kanban: veKanban
        ? {
            activas_asignadas: misTarjetas.length,
            vencidas: tarjetasVencidas,
            proximos_7_dias: tarjetasProximas,
          }
        : undefined,
      contratos_prueba_7_dias: vePlantilla ? contratosPorVencer.slice(0, 6) : undefined,
      total_contratos_alerta: vePlantilla ? contratosPorVencer.length : undefined,
      evaluaciones_nuevo_ingreso_vencidas: veEvals ? evalsVencidas : undefined,
      seguridad: veSeguridad
        ? {
            abiertos_total: hallazgos.length,
            vencidos_total: hallazgosVencidos.length,
            ejemplos_vencidos: hallazgosVencidos.slice(0, 5),
          }
        : undefined,
      entrevistas_hoy: veCandidatos
        ? entrevistas.slice(0, 8).map(c => ({ nombre: c.nombre, puesto: c.puesto }))
        : undefined,
      ausencias_pendientes_autorizar: esDev ? ausenciasPend.length : undefined,
      cumpleanos_proximos_3_dias: veCumple ? cumpleanios.slice(0, 6) : undefined,
    }
  },
}

const compararPeriodos: ToolDefinition = {
  declaration: {
    name: "comparar_periodos",
    description:
      "Compara un área operativa entre dos meses (YYYY-MM; por defecto mes actual contra mes anterior): capacitacion (cursos impartidos y aprobación), seguridad (hallazgos detectados y cerrados), contrataciones (candidatos e ingresos) o incidencias (retardos, omisiones e incumplimientos). Úsala cuando pidan 'compara este mes contra el pasado', 'cómo vamos vs el mes anterior' o comparar dos meses.",
    parameters: {
      type: "OBJECT",
      properties: {
        tema: {
          type: "STRING",
          enum: ["capacitacion", "seguridad", "contrataciones", "incidencias"],
          description: "Área a comparar entre ambos meses.",
        },
        mes_actual: {
          type: "STRING",
          description: "Mes más reciente en formato YYYY-MM (por defecto el mes actual).",
        },
        mes_anterior: {
          type: "STRING",
          description: "Mes base en formato YYYY-MM (por defecto el mes inmediato anterior a mes_actual).",
        },
      },
      required: ["tema"],
    },
  },
  allowed: () => true,
  execute: async (args, ctx) => {
    const tema = texto(args.tema) as "capacitacion" | "seguridad" | "contrataciones" | "incidencias"
    const mesActual = ES_MES.test(texto(args.mes_actual)) ? texto(args.mes_actual) : fechaHoyIso().slice(0, 7)
    const mesAnterior = ES_MES.test(texto(args.mes_anterior)) ? texto(args.mes_anterior) : mesAnteriorIso(mesActual)
    const rA = rangoMes(mesAnterior)
    const rB = rangoMes(mesActual)

    if (tema === "capacitacion") {
      if (!canAccessRoute(ctx.role, PLANTILLA_PATH)) return { error: "Tu rol no tiene acceso a Capacitación." }
      const filas = await leerTodas<{ fecha_aplicacion: string | null; calificacion: number | null }>(
        ctx.supabase,
        "employee_courses",
        "fecha_aplicacion, calificacion",
      )
      const resumir = (desde: string, hasta: string) => {
        const sub = filas.filter(f => f.fecha_aplicacion && f.fecha_aplicacion >= desde && f.fecha_aplicacion <= hasta)
        const aprobados = sub.filter(f => f.calificacion != null && f.calificacion >= APROBADO_MIN).length
        const conCal = sub.filter(f => f.calificacion != null)
        const promedio = conCal.length ? Math.round((conCal.reduce((s, f) => s + (f.calificacion ?? 0), 0) / conCal.length) * 10) / 10 : null
        return { registros: sub.length, aprobados, pct_aprobacion: sub.length ? Math.round((aprobados / sub.length) * 100) : 0, promedio }
      }
      const anterior = resumir(rA.desde, rA.hasta)
      const actual = resumir(rB.desde, rB.hasta)
      ctx.widgets.chart = {
        title: "Cursos registrados por mes",
        items: [
          { label: mesAnterior, value: anterior.registros },
          { label: mesActual, value: actual.registros },
        ],
      }
      return { tema, mes_anterior: { mes: mesAnterior, ...anterior }, mes_actual: { mes: mesActual, ...actual }, diferencia_registros: actual.registros - anterior.registros }
    }

    if (tema === "seguridad") {
      if (!canAccessRoute(ctx.role, SAFETY_HOME_PATH)) return { error: "Tu rol no tiene acceso a Seguridad e Higiene." }
      const filas = await leerTodas<{ finding_date: string | null; status: string | null }>(
        ctx.supabase,
        "safety_findings",
        "finding_date, status",
      )
      const resumir = (desde: string, hasta: string) => {
        const sub = filas.filter(f => f.finding_date && f.finding_date >= desde && f.finding_date <= hasta)
        const cerrados = sub.filter(f => f.status === "Cerrado").length
        return { detectados: sub.length, cerrados, abiertos: sub.length - cerrados }
      }
      const anterior = resumir(rA.desde, rA.hasta)
      const actual = resumir(rB.desde, rB.hasta)
      ctx.widgets.chart = {
        title: "Hallazgos Safe Walk por mes",
        items: [
          { label: mesAnterior, value: anterior.detectados },
          { label: mesActual, value: actual.detectados },
        ],
      }
      return { tema, mes_anterior: { mes: mesAnterior, ...anterior }, mes_actual: { mes: mesActual, ...actual }, diferencia_detectados: actual.detectados - anterior.detectados }
    }

    if (tema === "contrataciones") {
      if (!canAccessRoute(ctx.role, RECRUITMENT_CANDIDATES_PATH)) return { error: "Tu rol no tiene acceso a Reclutamiento." }
      const [empleados, candidatos] = await Promise.all([
        leerTodas<{ fecha_ingreso: string | null }>(ctx.supabase, "employees", "fecha_ingreso"),
        leerTodas<{ fecha_aplicacion: string | null; etapa: string }>(ctx.supabase, "candidatos", "fecha_aplicacion, etapa"),
      ])
      const resumir = (desde: string, hasta: string) => ({
        ingresos: empleados.filter(e => e.fecha_ingreso && e.fecha_ingreso >= desde && e.fecha_ingreso <= hasta).length,
        candidatos: candidatos.filter(c => c.fecha_aplicacion && c.fecha_aplicacion >= desde && c.fecha_aplicacion <= hasta).length,
      })
      const anterior = resumir(rA.desde, rA.hasta)
      const actual = resumir(rB.desde, rB.hasta)
      ctx.widgets.chart = {
        title: "Ingresos por mes",
        items: [
          { label: mesAnterior, value: anterior.ingresos },
          { label: mesActual, value: actual.ingresos },
        ],
      }
      return { tema, mes_anterior: { mes: mesAnterior, ...anterior }, mes_actual: { mes: mesActual, ...actual }, diferencia_ingresos: actual.ingresos - anterior.ingresos }
    }

    if (tema === "incidencias") {
      if (!canAccessRoute(ctx.role, HR_EMPLOYEES_PATH)) return { error: "Tu rol no tiene acceso a Incidencias." }
      const [retardos, omisiones, incumplimientos] = await Promise.all([
        leerTodas<{ fecha: string; cantidad: number }>(ctx.supabase, "retardos", "fecha, cantidad"),
        leerTodas<{ fecha: string; cantidad: number }>(ctx.supabase, "omisiones_marcaje", "fecha, cantidad"),
        leerTodas<{ fecha: string; cantidad: number }>(ctx.supabase, "incumplimientos_reglamento", "fecha, cantidad"),
      ])
      const sumar = (rows: Array<{ fecha: string; cantidad: number }>, desde: string, hasta: string) =>
        rows.filter(r => r.fecha >= desde && r.fecha <= hasta).reduce((s, r) => s + (r.cantidad ?? 0), 0)
      const resumir = (desde: string, hasta: string) => {
        const ret = sumar(retardos, desde, hasta)
        const omi = sumar(omisiones, desde, hasta)
        const inc = sumar(incumplimientos, desde, hasta)
        return { retardos: ret, omisiones: omi, incumplimientos: inc, total: ret + omi + inc }
      }
      const anterior = resumir(rA.desde, rA.hasta)
      const actual = resumir(rB.desde, rB.hasta)
      ctx.widgets.chart = {
        title: "Incidencias totales por mes",
        items: [
          { label: mesAnterior, value: anterior.total },
          { label: mesActual, value: actual.total },
        ],
      }
      return { tema, mes_anterior: { mes: mesAnterior, ...anterior }, mes_actual: { mes: mesActual, ...actual }, diferencia_total: actual.total - anterior.total }
    }

    return { error: "Tema no válido. Usa capacitacion, seguridad, contrataciones o incidencias." }
  },
}

const moverTarjetaKanban: ToolDefinition = {
  declaration: {
    name: "mover_tarjeta_kanban",
    description:
      "Propone actualizar una tarjeta existente de Kanban (cambiar columna/estado, prioridad o fecha límite). No guarda nada directo: muestra una tarjeta con Confirmar.",
    parameters: {
      type: "OBJECT",
      properties: {
        titulo: {
          type: "STRING",
          description: "Título o palabras clave de la tarjeta Kanban a modificar.",
        },
        estado: {
          type: "STRING",
          enum: ["por_hacer", "pendiente", "en_progreso", "concluido"],
          description: "Nuevo estado/columna opcional.",
        },
        prioridad: {
          type: "STRING",
          enum: ["alta", "media", "baja"],
          description: "Nueva prioridad opcional.",
        },
        fecha_limite: {
          type: "STRING",
          description: "Nueva fecha límite opcional en formato YYYY-MM-DD.",
        },
      },
      required: ["titulo"],
    },
  },
  allowed: (role: AppRole) =>
    canAccessRoute(role, TRAINING_WORKSPACE_PATH) || canAccessRoute(role, RECRUITMENT_ACTIVITIES_PATH),
  execute: async (args, ctx) => {
    const busqueda = texto(args.titulo)
    const estadoNuevo = texto(args.estado) as KanbanEstado | ""
    const prioridadNueva = texto(args.prioridad) as KanbanPrioridad | ""
    const fechaNueva = texto(args.fecha_limite)
    if (!busqueda) return { error: "Indica el título de la tarjeta que quieres actualizar." }
    if (!estadoNuevo && !prioridadNueva && !fechaNueva) {
      return { error: "Indica qué quieres cambiar (estado, prioridad o fecha límite)." }
    }
    if (fechaNueva && !ES_FECHA.test(fechaNueva)) {
      return { error: "La fecha límite debe ir en formato YYYY-MM-DD." }
    }

    const tarjetas = await leerTodas<{
      id: string
      tablero: string | null
      titulo: string
      estado: KanbanEstado
      prioridad: KanbanPrioridad
      fecha_limite: string | null
    }>(ctx.supabase, "kanban_tarjetas", "id, tablero, titulo, estado, prioridad, fecha_limite")

    const needle = normalizar(busqueda)
    const palabras = needle.split(/\s+/).filter(Boolean)
    const exactas = tarjetas.filter(t => normalizar(t.titulo) === needle)
    const coinciden = exactas.length
      ? exactas
      : tarjetas.filter(t => normalizar(t.titulo).includes(needle))
    const candidatas = coinciden.length
      ? coinciden
      : tarjetas.filter(t => palabras.every(p => normalizar(t.titulo).includes(p)))

    if (!candidatas.length) {
      return { error: `No encontré ninguna tarjeta Kanban que coincida con "${busqueda}".` }
    }
    if (candidatas.length > 1 && exactas.length !== 1) {
      return {
        requiere_aclaracion: true,
        opciones: candidatas.slice(0, 6).map(t => ({
          titulo: t.titulo,
          estado: ESTADO_LABEL[t.estado] ?? t.estado,
          fecha_limite: t.fecha_limite,
        })),
        aviso: "Hay varias tarjetas parecidas; pregunta cuál quiere modificar.",
      }
    }

    const target = candidatas[0]
    const cambios: string[] = []
    if (estadoNuevo && estadoNuevo !== target.estado) {
      cambios.push(`Estado: ${ESTADO_LABEL[target.estado] ?? target.estado} → ${ESTADO_LABEL[estadoNuevo]}`)
    }
    if (prioridadNueva && prioridadNueva !== target.prioridad) {
      cambios.push(`Prioridad: ${PRIORIDAD_LABEL[target.prioridad]} → ${PRIORIDAD_LABEL[prioridadNueva]}`)
    }
    if (fechaNueva && fechaNueva !== target.fecha_limite) {
      cambios.push(`Fecha límite: ${target.fecha_limite ?? "Sin fecha"} → ${fechaNueva}`)
    }
    if (!cambios.length) {
      return { aviso: `La tarjeta "${target.titulo}" ya tiene esos valores.` }
    }

    const lista = ctx.widgets.movimientosKanban ?? []
    ctx.widgets.movimientosKanban = [
      ...lista,
      {
        id: crypto.randomUUID(),
        tarjeta_id: target.id,
        titulo: target.titulo,
        estado: estadoNuevo || undefined,
        prioridad: prioridadNueva || undefined,
        fecha_limite: fechaNueva || undefined,
        resumen_cambios: cambios,
      },
    ]

    return {
      propuesta_lista: true,
      tarjeta: target.titulo,
      cambios,
      instruccion: "Muestra la tarjeta de confirmación al usuario para que pulse Confirmar; no digas que ya se actualizó.",
    }
  },
}

const proponerCursoEmpleado: ToolDefinition = {
  declaration: {
    name: "proponer_curso_empleado",
    description:
      "Propone registrar o actualizar la calificación de un curso a un empleado (tabla employee_courses). Solo para roles que editan Capacitación. Muestra una tarjeta con Confirmar y nunca guarda directo.",
    parameters: {
      type: "OBJECT",
      properties: {
        empleado: {
          type: "STRING",
          description: "Número de empleado o nombre completo de la persona.",
        },
        curso: {
          type: "STRING",
          description: "Nombre del curso del catálogo.",
        },
        calificacion: {
          type: "NUMBER",
          description: "Calificación numérica de 0 a 100.",
        },
        fecha: {
          type: "STRING",
          description: "Fecha de aplicación en formato YYYY-MM-DD (por defecto hoy).",
        },
      },
      required: ["empleado", "curso", "calificacion"],
    },
  },
  allowed: (role: AppRole) => ROLE_POLICIES[role].canEdit && canAccessRoute(role, PLANTILLA_PATH),
  execute: async (args, ctx) => {
    const qEmp = texto(args.empleado)
    const qCurso = texto(args.curso)
    const cal = Number(args.calificacion)
    const fecha = ES_FECHA.test(texto(args.fecha)) ? texto(args.fecha) : fechaHoyIso()

    if (!qEmp || !qCurso) return { error: "Falta indicar el empleado y el nombre del curso." }
    if (!Number.isFinite(cal) || cal < 0 || cal > 100) {
      return { error: "La calificación debe ser un número entre 0 y 100." }
    }

    const [empleados, cursos] = await Promise.all([
      leerTodas<{ id: string; numero: string | null; nombre: string; departamento: string | null }>(
        ctx.supabase,
        "employees",
        "id, numero, nombre, departamento",
      ),
      leerTodas<{ id: string; name: string }>(ctx.supabase, "courses", "id, name"),
    ])

    const numLimpio = qEmp.replace(/^#/, "")
    const empExacto = empleados.filter(e => e.numero === numLimpio)
    const palabras = normalizar(qEmp).split(/\s+/).filter(Boolean)
    const emps = empExacto.length
      ? empExacto
      : empleados.filter(e => palabras.every(p => normalizar(e.nombre).includes(p)))

    if (!emps.length) return { error: `No encontré a ningún empleado con "${qEmp}".` }
    if (emps.length > 1) {
      return {
        requiere_aclaracion: true,
        opciones_empleado: emps.slice(0, 6).map(e => `${e.numero ? `#${e.numero} ` : ""}${e.nombre}`),
        aviso: "Hay varios empleados con ese nombre; pide el número de empleado.",
      }
    }

    const cursosMatch = buscarCursos(cursos, qCurso)
    if (!cursosMatch.length) {
      const sugeridos = cursosParecidos(cursos, qCurso, 5).map(c => c.name)
      return {
        error: `No encontré el curso "${qCurso}" en el catálogo.`,
        ...(sugeridos.length ? { cursos_parecidos: sugeridos } : {}),
      }
    }
    if (cursosMatch.length > 1 && normalizar(cursosMatch[0].name) !== normalizar(qCurso)) {
      return {
        requiere_aclaracion: true,
        opciones_curso: cursosMatch.slice(0, 6).map(c => c.name),
        aviso: "Hay varios cursos parecidos; pregunta cuál es el exacto.",
      }
    }

    const emp = emps[0]
    const curso = cursosMatch[0]
    const { data: existentes } = await ctx.supabase
      .from("employee_courses")
      .select("id, calificacion, fecha_aplicacion")
      .eq("employee_id", emp.id)
      .eq("course_id", curso.id)
      .limit(1)
    const previo = (existentes?.[0] ?? null) as { id: string; calificacion: number | null; fecha_aplicacion: string | null } | null

    const lista = ctx.widgets.cursosEmpleado ?? []
    ctx.widgets.cursosEmpleado = [
      ...lista,
      {
        id: crypto.randomUUID(),
        registro_id: previo?.id ?? null,
        employee_id: emp.id,
        numero: emp.numero,
        nombre: emp.nombre,
        course_id: curso.id,
        curso_nombre: curso.name,
        calificacion: Math.round(cal * 10) / 10,
        fecha,
        calificacion_anterior: previo?.calificacion ?? null,
      },
    ]

    return {
      propuesta_lista: true,
      empleado: `${emp.numero ? `#${emp.numero} ` : ""}${emp.nombre}`,
      curso: curso.name,
      calificacion: Math.round(cal * 10) / 10,
      fecha,
      actualiza_existente: Boolean(previo),
      instruccion: "Pide al usuario que revise la tarjeta y pulse Confirmar; nunca digas que ya quedó guardado.",
    }
  },
}

export const herramientasOperacionDiaria: readonly ToolDefinition[] = [
  resumenMiDia,
  compararPeriodos,
  moverTarjetaKanban,
  proponerCursoEmpleado,
]
