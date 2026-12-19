import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"
import { canAccessRoute } from "@/lib/constants/roles"
import { fechaHoyIso, leerTodas, normalizar, type ToolDefinition } from "./base"
import { HR_DASHBOARD_PATH, PLAN_ANUAL_PATH, PLANTILLA_PATH } from "@/lib/workspace-paths"
import {
  cargarAlias,
  cargarCursos,
  cargarPlantillaConRequeridos,
  estadoDe,
  leerMes,
  mapaDeTomados,
  NOMBRE_MES,
  rangoDelMes,
  vincularCurso,
} from "./capacitacion-base"

/**
 * Métricas de capacitación: horas (como el indicador de Inicio: duración del curso por cada
 * registro con fecha), avance del Plan Anual contra lo impartido y el reporte mensual que junta
 * ambas con el cumplimiento.
 */

const redondear = (n: number) => Math.round(n * 10) / 10
const pct = (parte: number, total: number) => (total === 0 ? 0 : Math.round((parte / total) * 100))
const sinDuracion = (n: number) => (n === 1 ? "1 curso del catálogo no tiene duración capturada" : `${n} cursos del catálogo no tienen duración capturada`)

// ─── Horas ───────────────────────────────────────────────────────────────────

export async function calcularHoras(supabase: SupabaseClient, { desde, hasta, departamento = "" }: {
  desde: string
  hasta: string
  departamento?: string
}) {
  const cursos = await cargarCursos(supabase)
  const duracion = new Map(cursos.filter(c => Number(c.duration_hours) > 0).map(c => [c.id, Number(c.duration_hours)]))
  const ids = [...duracion.keys()]
  const [registros, empleados] = await Promise.all([
    ids.length
      ? leerTodas<{ employee_id: string | null; numero_empleado: string | null; course_id: string; fecha_aplicacion: string }>(
        supabase, "employee_courses", "employee_id, numero_empleado, course_id, fecha_aplicacion",
        t => t.select("employee_id, numero_empleado, course_id, fecha_aplicacion").in("course_id", ids).gte("fecha_aplicacion", desde).lt("fecha_aplicacion", hasta),
      )
      : Promise.resolve([]),
    leerTodas<{ id: string; departamento: string | null }>(supabase, "employees", "id, departamento"),
  ])
  const deptoDe = new Map(empleados.map(e => [e.id, e.departamento?.trim() || "Sin departamento"]))
  const filtro = normalizar(departamento)

  const filas = registros.flatMap(r => {
    // Un empleado dado de baja ya no tiene employee_id: se cuenta por su número y sin departamento.
    const persona = r.employee_id ?? `numero:${r.numero_empleado ?? ""}`
    const depto = (r.employee_id && deptoDe.get(r.employee_id)) || "Bajas o sin departamento"
    if (filtro && !normalizar(depto).includes(filtro)) return []
    return [{ persona, depto, mes: Number(r.fecha_aplicacion.slice(5, 7)), anio: Number(r.fecha_aplicacion.slice(0, 4)), fecha: r.fecha_aplicacion, horas: duracion.get(r.course_id) ?? 0, curso: r.course_id }]
  })
  return { filas, cursosSinDuracion: cursos.length - duracion.size }
}

type FilaHoras = Awaited<ReturnType<typeof calcularHoras>>["filas"][number]

function resumirHoras(filas: readonly FilaHoras[]) {
  const personas = new Set(filas.map(f => f.persona))
  const horas = filas.reduce((s, f) => s + f.horas, 0)
  return {
    horas: redondear(horas),
    personas: personas.size,
    promedio_por_persona: personas.size ? redondear(horas / personas.size) : 0,
    registros: filas.length,
  }
}

const horasCapacitacion: ToolDefinition = {
  declaration: {
    name: "horas_capacitacion",
    description:
      "Horas de capacitación (horas-hombre) de un año: total, personas capacitadas, promedio por persona, por mes y por departamento, y comparación con el mismo periodo del año anterior. Es el mismo cálculo del indicador de horas de Inicio (duración de cada curso por registro con fecha).",
    parameters: {
      type: "OBJECT",
      properties: {
        anio: { type: "NUMBER", description: "Año (por defecto el actual)." },
        departamento: { type: "STRING", description: "Departamento opcional." },
      },
    },
  },
  allowed: role => canAccessRoute(role, HR_DASHBOARD_PATH) || canAccessRoute(role, PLANTILLA_PATH),
  execute: async (args, { supabase }) => {
    const hoy = fechaHoyIso()
    const anioActual = Number(hoy.slice(0, 4))
    const anio = typeof args.anio === "number" && Number.isInteger(args.anio) ? args.anio : anioActual
    const departamento = typeof args.departamento === "string" ? args.departamento.trim() : ""
    const { filas, cursosSinDuracion } = await calcularHoras(supabase, { desde: `${anio - 1}-01-01`, hasta: `${anio + 1}-01-01`, departamento })

    const delAnio = filas.filter(f => f.anio === anio)
    // Año en curso: se compara contra el mismo periodo del año pasado (hasta el mismo día).
    const corte = anio === anioActual ? hoy.slice(5) : "12-31"
    const anterior = filas.filter(f => f.anio === anio - 1 && f.fecha.slice(5) <= corte)
    const actual = resumirHoras(delAnio)
    const previo = resumirHoras(anterior)

    const porDepto = new Map<string, FilaHoras[]>()
    for (const f of delAnio) porDepto.set(f.depto, [...(porDepto.get(f.depto) ?? []), f])

    return {
      anio,
      alcance: departamento || "Toda la plantilla",
      ...actual,
      por_mes: NOMBRE_MES.map((nombre, i) => ({ mes: nombre, ...resumirHoras(delAnio.filter(f => f.mes === i + 1)) }))
        .filter((m, i) => anio < anioActual || i + 1 <= Number(hoy.slice(5, 7))),
      por_departamento: [...porDepto].map(([departamento, lista]) => ({ departamento, ...resumirHoras(lista) }))
        .sort((a, b) => b.horas - a.horas).slice(0, 12),
      comparacion: {
        periodo: anio === anioActual ? `1 de enero al ${Number(hoy.slice(8))} de ${NOMBRE_MES[Number(hoy.slice(5, 7)) - 1]}` : "año completo",
        anio_anterior: anio - 1,
        horas_anio_anterior: previo.horas,
        variacion_pct: previo.horas ? Math.round(((actual.horas - previo.horas) / previo.horas) * 100) : null,
      },
      ...(cursosSinDuracion > 0 && { nota: `${sinDuracion(cursosSinDuracion)}: sus registros no suman horas.` }),
    }
  },
}

// ─── Avance del Plan Anual ───────────────────────────────────────────────────

export type EstadoPlan = "impartido" | "otro_mes" | "en_curso" | "atrasado" | "por_venir" | "sin_vincular"

const ETIQUETA_PLAN: Record<EstadoPlan, string> = {
  impartido: "Impartido en su mes",
  otro_mes: "Impartido en otro mes",
  en_curso: "Programado este mes, aún sin registros",
  atrasado: "Atrasado: su mes pasó sin registros",
  por_venir: "Por venir",
  sin_vincular: "Sin curso del catálogo: no se puede medir",
}

export async function calcularAvancePlan(supabase: SupabaseClient, anio: number) {
  const [plan, cursos, alias] = await Promise.all([
    leerTodas<{ mes: number; orden: number; nombre: string; area_solicitante: string; aplica_para: string; tipo: string }>(
      supabase, "plan_anual_cursos", "mes, orden, nombre, area_solicitante, aplica_para, tipo",
      t => t.select("mes, orden, nombre, area_solicitante, aplica_para, tipo").eq("anio", anio),
    ),
    cargarCursos(supabase),
    cargarAlias(supabase),
  ])
  const vinculados = plan.map(p => ({ ...p, curso: vincularCurso(p.nombre, cursos, alias) }))
  const ids = [...new Set(vinculados.flatMap(p => (p.curso ? [p.curso.id] : [])))]
  const registros = ids.length
    ? await leerTodas<{ course_id: string; fecha_aplicacion: string; employee_id: string | null }>(
      supabase, "employee_courses", "course_id, fecha_aplicacion, employee_id",
      t => t.select("course_id, fecha_aplicacion, employee_id").in("course_id", ids).gte("fecha_aplicacion", `${anio}-01-01`).lt("fecha_aplicacion", `${anio + 1}-01-01`),
    )
    : []

  const hoy = fechaHoyIso()
  const anioHoy = Number(hoy.slice(0, 4))
  const mesHoy = anio < anioHoy ? 13 : anio > anioHoy ? 0 : Number(hoy.slice(5, 7))

  const items = vinculados
    .sort((a, b) => a.mes - b.mes || a.orden - b.orden)
    .map(p => {
      const delCurso = p.curso ? registros.filter(r => r.course_id === p.curso!.id) : []
      const enSuMes = delCurso.filter(r => Number(r.fecha_aplicacion.slice(5, 7)) === p.mes)
      const meses = [...new Set(delCurso.map(r => Number(r.fecha_aplicacion.slice(5, 7))))].sort((a, b) => a - b)
      const estado: EstadoPlan = !p.curso ? "sin_vincular"
        : enSuMes.length ? "impartido"
        : delCurso.length ? "otro_mes"
        : p.mes < mesHoy ? "atrasado"
        : p.mes === mesHoy ? "en_curso"
        : "por_venir"
      return {
        mes: p.mes,
        curso: p.nombre,
        area_solicitante: p.area_solicitante,
        aplica_para: p.aplica_para,
        tipo: p.tipo,
        estado,
        estado_texto: ETIQUETA_PLAN[estado],
        personas_capacitadas: new Set((estado === "impartido" ? enSuMes : delCurso).map(r => r.employee_id ?? "")).size,
        ...(estado === "otro_mes" && { meses_impartido: meses.map(m => NOMBRE_MES[m - 1]) }),
      }
    })

  // A la fecha: lo programado hasta este mes (sin los que no se pueden medir).
  const medibles = items.filter(i => i.mes <= Math.min(mesHoy, 12) && i.estado !== "sin_vincular")
  const cumplidos = medibles.filter(i => i.estado === "impartido" || i.estado === "otro_mes")
  return {
    anio,
    items,
    resumen: {
      programados_en_el_anio: items.length,
      programados_a_la_fecha: medibles.length,
      impartidos_a_la_fecha: cumplidos.length,
      porcentaje_cumplimiento: pct(cumplidos.length, medibles.length),
      atrasados: items.filter(i => i.estado === "atrasado").length,
      sin_vincular: items.filter(i => i.estado === "sin_vincular").length,
    },
  }
}

const avancePlanAnual: ToolDefinition = {
  declaration: {
    name: "avance_plan_anual",
    description:
      "Avance del Plan Anual de capacitación contra lo realmente impartido (registros con fecha del curso): por curso programado dice si se impartió en su mes, en otro mes, si va atrasado o está por venir; porcentaje de cumplimiento a la fecha y resumen por mes. Úsala cuando pregunten cómo va el plan, qué cursos van atrasados o qué se dio en un mes.",
    parameters: {
      type: "OBJECT",
      properties: {
        anio: { type: "NUMBER", description: "Año del plan (por defecto el actual)." },
        mes: { type: "NUMBER", description: "Mes 1 a 12 opcional para ver solo ese mes." },
      },
    },
  },
  allowed: role => canAccessRoute(role, PLAN_ANUAL_PATH),
  execute: async (args, { supabase }) => {
    const anioHoy = Number(fechaHoyIso().slice(0, 4))
    const anio = typeof args.anio === "number" && Number.isInteger(args.anio) ? args.anio : anioHoy
    const mes = typeof args.mes === "number" && args.mes >= 1 && args.mes <= 12 ? Math.round(args.mes) : null
    const avance = await calcularAvancePlan(supabase, anio)
    if (!avance.items.length) return { anio, mensaje: `No hay cursos en el Plan Anual de ${anio}.` }

    const porMes = NOMBRE_MES.map((nombre, i) => {
      const delMes = avance.items.filter(it => it.mes === i + 1)
      return {
        mes: nombre,
        programados: delMes.length,
        impartidos: delMes.filter(it => it.estado === "impartido" || it.estado === "otro_mes").length,
        atrasados: delMes.filter(it => it.estado === "atrasado").length,
      }
    }).filter(m => m.programados > 0)

    return {
      anio,
      resumen: avance.resumen,
      ...(mes
        ? { mes: NOMBRE_MES[mes - 1], cursos: avance.items.filter(it => it.mes === mes) }
        : {
          por_mes: porMes,
          atrasados: avance.items.filter(it => it.estado === "atrasado").slice(0, 15),
          en_curso: avance.items.filter(it => it.estado === "en_curso"),
          sin_vincular: avance.items.filter(it => it.estado === "sin_vincular").map(it => it.curso).slice(0, 10),
        }),
      nota: "Impartido = hay registros de ese curso con fecha en el año. Los cursos sin curso del catálogo no se pueden medir: conviene ligarlos con un alias al cargar cursos.",
    }
  },
}

// ─── Reporte mensual ─────────────────────────────────────────────────────────

export async function calcularReporteMensual(supabase: SupabaseClient, anio: number, mes: number) {
  const { desde, hasta } = rangoDelMes(anio, mes)
  const [horas, avance, plantilla, cursos] = await Promise.all([
    calcularHoras(supabase, { desde, hasta }),
    calcularAvancePlan(supabase, anio),
    cargarPlantillaConRequeridos(supabase),
    cargarCursos(supabase),
  ])
  const nombreCurso = new Map(cursos.map(c => [c.id, c.name]))
  const idsRequeridos = [...new Set([...plantilla.requeridos.values()].flatMap(s => [...s]))]
  const registrosRequeridos = idsRequeridos.length
    ? await leerTodas<{ employee_id: string; course_id: string; calificacion: number | null }>(
      supabase, "employee_courses", "employee_id, course_id, calificacion",
      t => t.select("employee_id, course_id, calificacion").in("course_id", idsRequeridos),
    )
    : []
  const tomados = mapaDeTomados(registrosRequeridos)

  let exigidos = 0
  let aprobados = 0
  const pendientesPorCurso = new Map<string, number>()
  for (const [empleadoId, requeridos] of plantilla.requeridos) {
    for (const cursoId of requeridos) {
      exigidos++
      if (estadoDe(tomados, empleadoId, cursoId) === "aprobado") aprobados++
      else pendientesPorCurso.set(cursoId, (pendientesPorCurso.get(cursoId) ?? 0) + 1)
    }
  }

  const personasPorCurso = new Map<string, Set<string>>()
  for (const f of horas.filas) personasPorCurso.set(f.curso, (personasPorCurso.get(f.curso) ?? new Set()).add(f.persona))
  const planDelMes = avance.items.filter(i => i.mes === mes)

  return {
    periodo: `${NOMBRE_MES[mes - 1]} ${anio}`,
    horas: resumirHoras(horas.filas),
    cursos_impartidos: personasPorCurso.size,
    cursos_mas_impartidos: [...personasPorCurso]
      .map(([id, personas]) => ({ curso: nombreCurso.get(id) ?? "Curso", personas: personas.size }))
      .sort((a, b) => b.personas - a.personas).slice(0, 5),
    plan_del_mes: {
      programados: planDelMes.length,
      impartidos: planDelMes.filter(i => i.estado === "impartido" || i.estado === "otro_mes").length,
      pendientes: planDelMes.filter(i => i.estado === "en_curso" || i.estado === "atrasado").map(i => i.curso),
      sin_medir: planDelMes.filter(i => i.estado === "sin_vincular").map(i => i.curso),
    },
    plan_del_anio: avance.resumen,
    cumplimiento_general: { cursos_exigidos: exigidos, aprobados, porcentaje: pct(aprobados, exigidos) },
    cursos_con_mas_pendientes: [...pendientesPorCurso]
      .map(([id, pendientes]) => ({ curso: nombreCurso.get(id) ?? "Curso", pendientes }))
      .sort((a, b) => b.pendientes - a.pendientes).slice(0, 5),
    ...(horas.cursosSinDuracion > 0 && { nota_horas: `${sinDuracion(horas.cursosSinDuracion)}: no suman horas.` }),
  }
}

const reporteMensual: ToolDefinition = {
  declaration: {
    name: "reporte_mensual_capacitacion",
    description:
      "Reporte mensual de capacitación listo para enviar: horas, personas capacitadas, cursos impartidos, avance del Plan Anual del mes y del año, cumplimiento general y cursos con más pendientes. Úsala cuando pidan el reporte, resumen o informe del mes.",
    parameters: {
      type: "OBJECT",
      properties: {
        mes: { type: "STRING", description: "Mes en formato YYYY-MM (por defecto el mes en curso)." },
      },
    },
  },
  allowed: role => canAccessRoute(role, PLAN_ANUAL_PATH),
  execute: async (args, { supabase }) => {
    const hoy = fechaHoyIso()
    const elegido = leerMes(args.mes) ?? { anio: Number(hoy.slice(0, 4)), mes: Number(hoy.slice(5, 7)) }
    const reporte = await calcularReporteMensual(supabase, elegido.anio, elegido.mes)
    return {
      ...reporte,
      instruccion: `Redacta el reporte dentro de un bloque \`\`\`mensaje (Asunto: Reporte de capacitación de ${reporte.periodo}) con secciones breves: horas y personas, plan del mes, cumplimiento y pendientes. Después ofrece el PDF llamando a preparar_exportacion con reporte reporte_mensual_capacitacion y mes ${elegido.anio}-${String(elegido.mes).padStart(2, "0")}.`,
    }
  },
}

export const herramientasMetricasCapacitacion: readonly ToolDefinition[] = [horasCapacitacion, avancePlanAnual, reporteMensual]
