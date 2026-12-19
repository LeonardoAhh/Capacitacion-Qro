import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"
import { canAccessRoute } from "@/lib/constants/roles"
import { HR_DASHBOARD_PATH } from "@/lib/workspace-paths"
import { APROBADO_MIN, diasEntre, fechaHoyIso, leerTodas, normalizar, sumarDiasIso, type ToolDefinition } from "./base"
import {
  cargarAlias,
  cargarCursos,
  cargarPlantillaConRequeridos,
  esInduccion,
  estadoDe,
  leerMes,
  mapaDeTomados,
  NOMBRE_MES,
  vincularCurso,
  type Empleado,
} from "./capacitacion-base"
import { buscarCursos, cursosParecidos } from "./cursos"
import { PLANTILLA_PATH, PLAN_ANUAL_PATH } from "@/lib/workspace-paths"

/**
 * Análisis y planeación de capacitación: eficacia de los cursos, inducción de nuevos ingresos,
 * grupos para impartir un curso y qué conviene programar. Todo es de consulta: nada se guarda.
 */

const pct = (parte: number, total: number) => (total === 0 ? 0 : Math.round((parte / total) * 100))
const persona = (e: Pick<Empleado, "numero" | "nombre">) => `${e.nombre}${e.numero ? ` (#${e.numero})` : ""}`

// ─── Eficacia ────────────────────────────────────────────────────────────────

const eficaciaCursos: ToolDefinition = {
  declaration: {
    name: "eficacia_cursos",
    description:
      "Eficacia de los cursos según sus calificaciones: cursos con más reprobados (menos de 7) o con promedio bajo, y personas que reprobaron el mismo curso dos veces o más sin aprobarlo (candidatas a reforzamiento). Filtra por año y departamento.",
    parameters: {
      type: "OBJECT",
      properties: {
        anio: { type: "NUMBER", description: "Año de aplicación opcional (por defecto, todos)." },
        departamento: { type: "STRING", description: "Departamento opcional." },
        minimo: { type: "NUMBER", description: "Registros mínimos para evaluar un curso (por defecto 5)." },
      },
    },
  },
  allowed: role => canAccessRoute(role, HR_DASHBOARD_PATH) || canAccessRoute(role, PLANTILLA_PATH),
  execute: async (args, { supabase }) => {
    const anio = typeof args.anio === "number" && Number.isInteger(args.anio) ? args.anio : null
    const depFiltro = typeof args.departamento === "string" ? normalizar(args.departamento) : ""
    const minimo = typeof args.minimo === "number" ? Math.max(1, Math.round(args.minimo)) : 5
    const columnas = "employee_id, course_id, calificacion, fecha_aplicacion"
    const [cursos, empleados, registros] = await Promise.all([
      cargarCursos(supabase),
      leerTodas<Pick<Empleado, "id" | "numero" | "nombre" | "departamento">>(supabase, "employees", "id, numero, nombre, departamento"),
      leerTodas<{ employee_id: string | null; course_id: string | null; calificacion: number | null; fecha_aplicacion: string | null }>(
        supabase, "employee_courses", columnas,
        t => {
          const q = t.select(columnas).not("calificacion", "is", null).not("course_id", "is", null)
          return anio ? q.gte("fecha_aplicacion", `${anio}-01-01`).lt("fecha_aplicacion", `${anio + 1}-01-01`) : q
        },
      ),
    ])
    const empleadoPorId = new Map(empleados.map(e => [e.id, e]))
    const nombreCurso = new Map(cursos.map(c => [c.id, c.name]))
    const filas = registros.filter(r => {
      if (!depFiltro) return true
      const e = r.employee_id ? empleadoPorId.get(r.employee_id) : undefined
      return Boolean(e && normalizar(e.departamento ?? "").includes(depFiltro))
    })

    const porCurso = new Map<string, number[]>()
    for (const r of filas) porCurso.set(r.course_id!, [...(porCurso.get(r.course_id!) ?? []), r.calificacion!])
    const evaluados = [...porCurso]
      .filter(([, califs]) => califs.length >= minimo)
      .map(([id, califs]) => {
        const reprobados = califs.filter(c => c < APROBADO_MIN).length
        return {
          curso: nombreCurso.get(id) ?? "Curso",
          registros: califs.length,
          promedio: Number((califs.reduce((s, c) => s + c, 0) / califs.length).toFixed(1)),
          reprobados,
          porcentaje_reprobados: pct(reprobados, califs.length),
        }
      })

    // Reprobó el mismo curso dos veces o más y no lo ha aprobado.
    const intentos = new Map<string, { reprobados: number; aprobado: boolean }>()
    for (const r of filas) {
      if (!r.employee_id) continue
      const clave = `${r.employee_id}|${r.course_id}`
      const actual = intentos.get(clave) ?? { reprobados: 0, aprobado: false }
      if (r.calificacion! >= APROBADO_MIN) actual.aprobado = true
      else actual.reprobados++
      intentos.set(clave, actual)
    }
    const reforzamiento = [...intentos]
      .filter(([, v]) => v.reprobados >= 2 && !v.aprobado)
      .map(([clave, v]) => {
        const [empleadoId, cursoId] = clave.split("|")
        const e = empleadoPorId.get(empleadoId)
        return { persona: e ? persona(e) : "Baja", departamento: e?.departamento ?? null, curso: nombreCurso.get(cursoId) ?? "Curso", intentos_reprobados: v.reprobados }
      })
      .sort((a, b) => b.intentos_reprobados - a.intentos_reprobados)

    const todas = filas.map(r => r.calificacion!)
    return {
      alcance: [anio ? String(anio) : "Todos los años", depFiltro ? args.departamento : null].filter(Boolean).join(" · "),
      registros_con_calificacion: todas.length,
      promedio_general: todas.length ? Number((todas.reduce((s, c) => s + c, 0) / todas.length).toFixed(1)) : null,
      porcentaje_reprobados_general: pct(todas.filter(c => c < APROBADO_MIN).length, todas.length),
      cursos_con_mas_reprobados: [...evaluados].sort((a, b) => b.porcentaje_reprobados - a.porcentaje_reprobados || a.promedio - b.promedio).slice(0, 10),
      cursos_con_promedio_mas_bajo: [...evaluados].sort((a, b) => a.promedio - b.promedio).slice(0, 5),
      reforzamiento: { total: reforzamiento.length, personas: reforzamiento.slice(0, 20) },
      nota: `Solo se evalúan cursos con ${minimo === 1 ? "al menos 1 registro" : `${minimo} registros o más`}. Reprobado = menos de ${APROBADO_MIN}.`,
    }
  },
}

// ─── Inducción de nuevos ingresos ────────────────────────────────────────────

const induccionNuevosIngresos: ToolDefinition = {
  declaration: {
    name: "induccion_nuevos_ingresos",
    description:
      "Quién ingresó en los últimos días (30, 60 o 90) y qué cursos de su puesto le faltan, con los de inducción primero y el avance de cada persona. Úsala para revisar que los nuevos no pasen su periodo de prueba sin capacitación.",
    parameters: {
      type: "OBJECT",
      properties: {
        dias: { type: "NUMBER", description: "Ventana de días desde el ingreso (por defecto 60)." },
        departamento: { type: "STRING", description: "Departamento opcional." },
      },
    },
  },
  allowed: role => canAccessRoute(role, PLANTILLA_PATH),
  execute: async (args, { supabase }) => {
    const dias = typeof args.dias === "number" ? Math.min(180, Math.max(7, Math.round(args.dias))) : 60
    const depFiltro = typeof args.departamento === "string" ? normalizar(args.departamento) : ""
    const hoy = fechaHoyIso()
    const desde = sumarDiasIso(hoy, -dias)
    const [plantilla, cursos] = await Promise.all([cargarPlantillaConRequeridos(supabase), cargarCursos(supabase)])
    const cursoPorId = new Map(cursos.map(c => [c.id, c]))
    const nuevos = plantilla.empleados.filter(e =>
      e.fecha_ingreso && e.fecha_ingreso >= desde && e.fecha_ingreso <= hoy &&
      (!depFiltro || normalizar(e.departamento ?? "").includes(depFiltro)))
    if (!nuevos.length) return { dias, mensaje: `Nadie ingresó en los últimos ${dias} días${depFiltro ? " en ese departamento" : ""}.` }

    const ids = nuevos.map(e => e.id)
    const registros = await leerTodas<{ employee_id: string; course_id: string | null; calificacion: number | null }>(
      supabase, "employee_courses", "employee_id, course_id, calificacion",
      t => t.select("employee_id, course_id, calificacion").in("employee_id", ids),
    )
    const tomados = mapaDeTomados(registros)

    const personas = nuevos.map(e => {
      const requeridos = [...(plantilla.requeridos.get(e.id) ?? [])]
      const faltan = requeridos
        .filter(id => estadoDe(tomados, e.id, id) !== "aprobado")
        .map(id => cursoPorId.get(id))
        .filter((c): c is NonNullable<typeof c> => Boolean(c))
        .sort((a, b) => Number(esInduccion(b)) - Number(esInduccion(a)))
      return {
        persona: persona(e),
        departamento: e.departamento,
        puesto: e.puesto,
        ingreso: e.fecha_ingreso,
        dias_desde_ingreso: diasEntre(e.fecha_ingreso!, hoy),
        cursos_requeridos: requeridos.length,
        avance_pct: requeridos.length ? pct(requeridos.length - faltan.length, requeridos.length) : null,
        pendientes_de_induccion: faltan.filter(esInduccion).length,
        pendientes: faltan.slice(0, 6).map(c => c.name),
      }
    }).sort((a, b) => (a.avance_pct ?? 101) - (b.avance_pct ?? 101) || b.dias_desde_ingreso - a.dias_desde_ingreso)

    return {
      dias,
      ingresos: personas.length,
      al_corriente: personas.filter(p => p.avance_pct === 100).length,
      con_pendientes: personas.filter(p => p.avance_pct !== null && p.avance_pct < 100).length,
      sin_cursos_exigidos: personas.filter(p => p.avance_pct === null).length,
      personas: personas.slice(0, 25),
      nota: "Sin cursos exigidos = su puesto no está en el catálogo de su departamento o no tiene cursos asignados.",
    }
  },
}

// ─── Grupos para un curso ────────────────────────────────────────────────────

export type AgruparPor = "turno" | "departamento" | "turno_departamento"

/** Pendientes de un curso repartidos en grupos parejos por turno y/o departamento. */
export async function calcularGruposCurso(supabase: SupabaseClient, { curso, tamano, agrupar }: { curso: string; tamano: number; agrupar: AgruparPor }) {
  const cursos = await cargarCursos(supabase)
  const coincidencias = buscarCursos(cursos, curso)
  if (!coincidencias.length) return { ok: false as const, error: `No encontré el curso "${curso}".`, cursos_parecidos: cursosParecidos(cursos, curso).map(c => c.name) }
  if (coincidencias.length > 1) return { ok: false as const, aclarar: "Hay varios cursos con ese nombre; pide cuál.", cursos: coincidencias.slice(0, 6).map(c => c.name) }
  const elegido = coincidencias[0]

  const [plantilla, registros] = await Promise.all([
    cargarPlantillaConRequeridos(supabase),
    leerTodas<{ employee_id: string; course_id: string; calificacion: number | null }>(
      supabase, "employee_courses", "employee_id, course_id, calificacion",
      t => t.select("employee_id, course_id, calificacion").eq("course_id", elegido.id),
    ),
  ])
  const tomados = mapaDeTomados(registros)
  const pendientes = plantilla.empleados
    .filter(e => plantilla.requeridos.get(e.id)?.has(elegido.id) && estadoDe(tomados, e.id, elegido.id) !== "aprobado")
    .map(e => ({ ...e, estado: estadoDe(tomados, e.id, elegido.id) === "reprobado" ? "Reprobado" : "Pendiente", departamento: plantilla.departamentoDe.get(e.id) ?? e.departamento }))

  const claveDe = (e: (typeof pendientes)[number]) => {
    const turno = e.turno?.trim() ? `Turno ${e.turno.trim()}` : "Sin turno"
    const depto = e.departamento?.trim() || "Sin departamento"
    return agrupar === "turno" ? turno : agrupar === "departamento" ? depto : `${turno} · ${depto}`
  }
  const porClave = new Map<string, typeof pendientes>()
  for (const e of pendientes) porClave.set(claveDe(e), [...(porClave.get(claveDe(e)) ?? []), e])

  // Grupos parejos: 23 personas con tope de 15 son 2 grupos de 12 y 11, no 15 y 8.
  const grupos = [...porClave].sort(([a], [b]) => a.localeCompare(b, "es")).flatMap(([clave, lista]) => {
    const ordenada = [...lista].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
    const cantidad = Math.max(1, Math.ceil(ordenada.length / tamano))
    const porGrupo = Math.ceil(ordenada.length / cantidad)
    return Array.from({ length: cantidad }, (_, i) => ({
      nombre: cantidad > 1 ? `${clave} · Grupo ${i + 1} de ${cantidad}` : clave,
      integrantes: ordenada.slice(i * porGrupo, (i + 1) * porGrupo),
    })).filter(g => g.integrantes.length)
  })
  return { ok: true as const, curso: elegido.name, total: pendientes.length, grupos }
}

const leerAgrupar = (valor: unknown): AgruparPor =>
  valor === "departamento" || valor === "turno_departamento" ? valor : "turno"
const leerTamano = (valor: unknown) => (typeof valor === "number" ? Math.min(40, Math.max(3, Math.round(valor))) : 15)

const armarGruposCurso: ToolDefinition = {
  declaration: {
    name: "armar_grupos_curso",
    description:
      "Arma grupos para impartir un curso con las personas a quienes les falta (sin tomarlo o reprobado), separados por turno, departamento o ambos, en grupos parejos de un tamaño máximo. Para la lista completa de asistencia, usa preparar_exportacion con el reporte grupos_curso.",
    parameters: {
      type: "OBJECT",
      properties: {
        curso: { type: "STRING", description: "Nombre del curso." },
        tamano: { type: "NUMBER", description: "Máximo de personas por grupo (por defecto 15)." },
        agrupar_por: { type: "STRING", enum: ["turno", "departamento", "turno_departamento"], description: "Criterio para separar (por defecto turno)." },
      },
      required: ["curso"],
    },
  },
  allowed: role => canAccessRoute(role, PLANTILLA_PATH),
  execute: async (args, { supabase }) => {
    const curso = typeof args.curso === "string" ? args.curso.trim() : ""
    if (!curso) return { error: "Indica el curso." }
    const tamano = leerTamano(args.tamano)
    const resultado = await calcularGruposCurso(supabase, { curso, tamano, agrupar: leerAgrupar(args.agrupar_por) })
    if (!resultado.ok) return resultado
    if (!resultado.total) return { curso: resultado.curso, mensaje: "A nadie le falta este curso." }
    return {
      curso: resultado.curso,
      personas_pendientes: resultado.total,
      tamano_maximo: tamano,
      grupos: resultado.grupos.map(g => ({
        grupo: g.nombre,
        personas: g.integrantes.length,
        integrantes: g.integrantes.slice(0, 8).map(persona),
        ...(g.integrantes.length > 8 && { y_mas: g.integrantes.length - 8 }),
      })),
      instruccion: "Muestra los grupos en una tabla corta (grupo, personas) y ofrece la lista de asistencia completa con preparar_exportacion (reporte grupos_curso, con el mismo curso, tamaño y criterio).",
    }
  },
}

// ─── Qué programar ───────────────────────────────────────────────────────────

const sugerirProgramacion: ToolDefinition = {
  declaration: {
    name: "sugerir_programacion",
    description:
      "Propuesta de cursos para programar en un mes, ordenada por pendientes de la plantilla, lo que pidió la DNC para ese mes, si ya está o no en el Plan Anual y su índice de reprobación. Cada curso trae sus razones. Es solo una sugerencia: no modifica el Plan Anual.",
    parameters: {
      type: "OBJECT",
      properties: {
        mes: { type: "STRING", description: "Mes a planear en formato YYYY-MM (por defecto el siguiente)." },
        limite: { type: "NUMBER", description: "Cuántos cursos sugerir (por defecto 8)." },
      },
    },
  },
  allowed: role => canAccessRoute(role, PLAN_ANUAL_PATH),
  execute: async (args, { supabase }) => {
    const hoy = fechaHoyIso()
    const siguiente = Number(hoy.slice(5, 7)) === 12
      ? { anio: Number(hoy.slice(0, 4)) + 1, mes: 1 }
      : { anio: Number(hoy.slice(0, 4)), mes: Number(hoy.slice(5, 7)) + 1 }
    const { anio, mes } = leerMes(args.mes) ?? siguiente
    const limite = typeof args.limite === "number" ? Math.min(15, Math.max(3, Math.round(args.limite))) : 8

    const [plantilla, cursos, alias, plan, reportes, departamentos] = await Promise.all([
      cargarPlantillaConRequeridos(supabase),
      cargarCursos(supabase),
      cargarAlias(supabase),
      leerTodas<{ mes: number; nombre: string }>(supabase, "plan_anual_cursos", "mes, nombre", t => t.select("mes, nombre").eq("anio", anio)),
      leerTodas<{ id: string; department_id: string }>(supabase, "dnc_reportes", "id, department_id", t => t.select("id, department_id").eq("anio", anio)),
      leerTodas<{ id: string; name: string }>(supabase, "departments", "id, name"),
    ])
    const necesidades = reportes.length
      ? await leerTodas<{ reporte_id: string; course_id: string | null; curso_nombre: string; mes_sugerido: number }>(
        supabase, "dnc_necesidades", "reporte_id, course_id, curso_nombre, mes_sugerido",
        t => t.select("reporte_id, course_id, curso_nombre, mes_sugerido").in("reporte_id", reportes.map(r => r.id)),
      )
      : []
    const idsRequeridos = [...new Set([...plantilla.requeridos.values()].flatMap(s => [...s]))]
    const registros = idsRequeridos.length
      ? await leerTodas<{ employee_id: string; course_id: string; calificacion: number | null }>(
        supabase, "employee_courses", "employee_id, course_id, calificacion",
        t => t.select("employee_id, course_id, calificacion").in("course_id", idsRequeridos),
      )
      : []
    const tomados = mapaDeTomados(registros)
    const nombreDepto = new Map(departamentos.map(d => [d.id, d.name]))
    const deptoDeReporte = new Map(reportes.map(r => [r.id, nombreDepto.get(r.department_id) ?? "Departamento"]))

    const pendientes = new Map<string, number>()
    for (const [empleadoId, requeridos] of plantilla.requeridos) {
      for (const id of requeridos) if (estadoDe(tomados, empleadoId, id) !== "aprobado") pendientes.set(id, (pendientes.get(id) ?? 0) + 1)
    }
    const calificaciones = new Map<string, { total: number; reprobados: number }>()
    for (const r of registros) {
      if (r.calificacion === null) continue
      const c = calificaciones.get(r.course_id) ?? { total: 0, reprobados: 0 }
      c.total++
      if (r.calificacion < APROBADO_MIN) c.reprobados++
      calificaciones.set(r.course_id, c)
    }
    const mesesEnPlan = new Map<string, Set<number>>()
    const planSinLigar: string[] = []
    for (const p of plan) {
      const c = vincularCurso(p.nombre, cursos, alias)
      if (c) mesesEnPlan.set(c.id, (mesesEnPlan.get(c.id) ?? new Set()).add(p.mes))
      else planSinLigar.push(`${p.nombre} (${NOMBRE_MES[p.mes - 1]})`)
    }
    const dnc = new Map<string, { deptos: Set<string>; meses: Set<number> }>()
    for (const n of necesidades) {
      const id = n.course_id ?? vincularCurso(n.curso_nombre, cursos, alias)?.id
      if (!id) continue
      const d = dnc.get(id) ?? { deptos: new Set(), meses: new Set() }
      d.deptos.add(deptoDeReporte.get(n.reporte_id) ?? "Departamento")
      d.meses.add(n.mes_sugerido)
      dnc.set(id, d)
    }

    const yaProgramados = cursos.filter(c => mesesEnPlan.get(c.id)?.has(mes)).map(c => c.name)
    const candidatos = cursos
      .filter(c => !mesesEnPlan.get(c.id)?.has(mes) && ((pendientes.get(c.id) ?? 0) > 0 || dnc.has(c.id)))
      .map(c => {
        const faltan = pendientes.get(c.id) ?? 0
        const pedido = dnc.get(c.id)
        const enEsteMes = pedido?.meses.has(mes) ?? false
        const calif = calificaciones.get(c.id)
        const reprobacion = calif && calif.total >= 5 ? pct(calif.reprobados, calif.total) : null
        const enPlan = [...(mesesEnPlan.get(c.id) ?? [])].sort((a, b) => a - b)
        const razones = [
          faltan > 0 && `${faltan} ${faltan === 1 ? "persona lo tiene" : "personas lo tienen"} pendiente`,
          pedido && (enEsteMes
            ? `La DNC de ${[...pedido.deptos].join(", ")} lo pidió para ${NOMBRE_MES[mes - 1]}`
            : `La DNC de ${[...pedido.deptos].join(", ")} lo pidió para ${[...pedido.meses].map(m => NOMBRE_MES[m - 1]).join(", ")}`),
          enPlan.length ? `En el Plan ${anio} está en ${enPlan.map(m => NOMBRE_MES[m - 1]).join(", ")}` : `No está en el Plan Anual ${anio}`,
          reprobacion !== null && reprobacion >= 30 && `${reprobacion}% de reprobados: conviene reforzarlo`,
        ].filter((r): r is string => Boolean(r))
        const puntaje = faltan + (enEsteMes ? 30 : pedido ? 10 : 0) + (reprobacion !== null && reprobacion >= 30 ? 10 : 0) + (enPlan.length ? 0 : 5)
        return { curso: c.name, tipo: c.tipo, pendientes: faltan, puntaje, razones }
      })
      .sort((a, b) => b.puntaje - a.puntaje)

    return {
      mes: `${NOMBRE_MES[mes - 1]} ${anio}`,
      sugeridos: candidatos.slice(0, limite).map(({ puntaje: _puntaje, ...c }) => c),
      ya_programados_en_el_mes: yaProgramados,
      // Lo que el Plan tiene con un nombre que no coincide con el catálogo no se pudo considerar.
      ...(planSinLigar.length && { plan_sin_ligar_al_catalogo: planSinLigar.slice(0, 10) }),
      ...(!reportes.length && { nota: `No hay DNC capturada para ${anio}: la propuesta se basa en pendientes y reprobación.` }),
      instruccion: "Presenta la propuesta con sus razones; aclara que es una sugerencia y que el Plan Anual no se modifica.",
    }
  },
}

export const herramientasPlaneacionCapacitacion: readonly ToolDefinition[] = [eficaciaCursos, induccionNuevosIngresos, armarGruposCurso, sugerirProgramacion]
