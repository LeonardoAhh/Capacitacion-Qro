import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"
import { canAccessRoute } from "@/lib/constants/roles"
import type { PeriodoModo } from "@/lib/catalogo"
import {
  calcularCumplimiento,
  COLUMNAS_EMPLEADO_CUMPLIMIENTO,
  COLUMNAS_ENTREGA_CUMPLIMIENTO,
  COLUMNAS_EVALUACION_CUMPLIMIENTO,
  COLUMNAS_NUEVO_INGRESO_CUMPLIMIENTO,
  evaluacionesDelPeriodo,
  patronAnioPeriodo,
  type EmpleadoCumplimiento,
  type EmpleadoCumplimientoRow,
  type EntregaCumplimientoRow,
  type EvaluacionCumplimientoRow,
  type NuevoIngresoCumplimientoRow,
} from "@/lib/desempeno/cumplimiento"
import { periodoAEvaluar } from "@/lib/desempeno/periodo-empleado"
import { getVentanaEntrega, leerRecepcionFisicos } from "@/lib/desempeno/ventana-entrega"
import { diasEntre, fechaHoyIso, leerTodas, normalizar, type ToolDefinition } from "./base"
import { CUMPLIMIENTO_PATH } from "@/lib/workspace-paths"

export const pendienteDeEntrega = (p: EmpleadoCumplimiento) => p.estatus === "pendiente"
export const fisicoPorRecibir = (p: EmpleadoCumplimiento) => p.estatus === "auto" && !p.fisicoEntregado
export const departamentoDe = (p: EmpleadoCumplimiento) => p.departamento?.trim() || "Sin departamento"

/**
 * Avance de las evaluaciones del periodo que se evalúa hoy, con el mismo cálculo que la página de
 * Cumplimiento, y quién evalúa a cada departamento según los grupos de evaluadores. Lo usan la
 * consulta del asistente y su exportación a Excel o PDF.
 */
export async function cargarAvanceEvaluaciones(supabase: SupabaseClient, modo: PeriodoModo) {
  const recepcion = await leerRecepcionFisicos(supabase)
  const periodo = periodoAEvaluar(modo, recepcion)
  const patron = patronAnioPeriodo(periodo)

  const [empleados, nuevosIngresos, evaluaciones, entregas, departamentos, grupos, evaluadores] = await Promise.all([
    leerTodas<EmpleadoCumplimientoRow>(supabase, "employees", COLUMNAS_EMPLEADO_CUMPLIMIENTO),
    leerTodas<NuevoIngresoCumplimientoRow>(supabase, "nuevo_ingreso", COLUMNAS_NUEVO_INGRESO_CUMPLIMIENTO),
    patron
      ? leerTodas<EvaluacionCumplimientoRow>(
        supabase,
        "evaluaciones_desempeno",
        COLUMNAS_EVALUACION_CUMPLIMIENTO,
        table => table.select(COLUMNAS_EVALUACION_CUMPLIMIENTO).ilike("periodo", patron).order("id"),
      )
      : Promise.resolve([]),
    leerTodas<EntregaCumplimientoRow>(
      supabase,
      "desempeno_entregas",
      COLUMNAS_ENTREGA_CUMPLIMIENTO,
      table => table.select(COLUMNAS_ENTREGA_CUMPLIMIENTO).eq("periodo", periodo),
    ),
    leerTodas<{ id: string; name: string }>(supabase, "departments", "id, name"),
    leerTodas<{ id: string; department_id: string | null }>(supabase, "evaluator_groups", "id, department_id"),
    leerTodas<{ group_id: string; numero_empleado: string; activo: boolean | null }>(
      supabase,
      "evaluators",
      "group_id, numero_empleado, activo",
    ),
  ])

  const { personas, resumen } = calcularCumplimiento({
    periodo,
    recepcion,
    empleados,
    nuevosIngresos,
    evaluaciones: evaluacionesDelPeriodo(evaluaciones, periodo),
    entregas,
  })

  // Evaluadores responsables: los de cada grupo con departamento. Los grupos sin departamento
  // (Dirección, Gerencia) pueden evaluar a cualquiera, así que no se les atribuyen pendientes.
  const nombrePorNumero = new Map<string, string>()
  for (const e of [...empleados, ...nuevosIngresos]) if (e.numero && !nombrePorNumero.has(e.numero)) nombrePorNumero.set(e.numero, e.nombre)
  const deptoPorId = new Map(departamentos.map(d => [d.id, d.name]))
  const grupoDepto = new Map(grupos.map(g => [g.id, g.department_id ? deptoPorId.get(g.department_id) ?? null : null]))
  const responsables = new Map<string, Set<string>>()
  const numerosDe = new Map<string, Set<string>>()
  const generales = new Set<string>()
  for (const ev of evaluadores) {
    if (ev.activo === false) continue
    const nombre = nombrePorNumero.get(ev.numero_empleado) ?? `No. ${ev.numero_empleado}`
    const depto = grupoDepto.get(ev.group_id)
    if (!depto) { generales.add(nombre); continue }
    responsables.set(nombre, (responsables.get(nombre) ?? new Set()).add(normalizar(depto)))
    numerosDe.set(nombre, (numerosDe.get(nombre) ?? new Set()).add(ev.numero_empleado))
  }

  return {
    periodo,
    recepcion,
    modo,
    personas,
    elegibles: personas.filter(p => p.estatus !== "no_aplica"),
    resumen,
    responsables,
    generales,
    /** Nadie se evalúa a sí mismo: su propia evaluación no cuenta en sus pendientes. */
    evaluaA: (nombre: string, p: EmpleadoCumplimiento) => !numerosDe.get(nombre)?.has(p.numero),
    responsablesDe: (depto: string) =>
      [...responsables].filter(([, deptos]) => deptos.has(normalizar(depto))).map(([nombre]) => nombre),
  }
}

export type AvanceEvaluaciones = Awaited<ReturnType<typeof cargarAvanceEvaluaciones>>

/**
 * Filtros por departamento y por evaluador (nombre parcial). Con evaluador, solo sus departamentos
 * y sin su propia evaluación.
 */
export function filtrarAvance(avance: AvanceEvaluaciones, departamento: string, evaluador: string) {
  const depFiltro = normalizar(departamento)
  const evalFiltro = normalizar(evaluador)
  const coincideEvaluador = (nombre: string) => !evalFiltro || normalizar(nombre).includes(evalFiltro)
  const evaluadoresBuscados = evalFiltro ? [...avance.responsables.keys()].filter(coincideEvaluador) : []
  const deptosDelEvaluador = evalFiltro
    ? new Set(evaluadoresBuscados.flatMap(nombre => [...avance.responsables.get(nombre)!]))
    : null
  const deptoVisible = (depto: string) =>
    (!depFiltro || normalizar(depto).includes(depFiltro)) && (!deptosDelEvaluador || deptosDelEvaluador.has(normalizar(depto)))
  return {
    filtrado: Boolean(depFiltro || evalFiltro),
    coincideEvaluador,
    deptoVisible,
    personas: avance.elegibles.filter(p =>
      deptoVisible(departamentoDe(p)) && evaluadoresBuscados.every(nombre => avance.evaluaA(nombre, p))),
  }
}

const isoLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

/** Avance de las evaluaciones del periodo vigente por departamento, evaluador y firmante. */
export const cumplimientoEvaluaciones: ToolDefinition = {
  declaration: {
    name: "cumplimiento_evaluaciones",
    description:
      "Avance de las evaluaciones de desempeño del periodo que se evalúa hoy (el mismo de la página Cumplimiento): entregadas, pendientes y formatos físicos por departamento; qué evaluadores van atrasados según los departamentos de su grupo; cuántas firmó cada evaluador y cuántos físicos le faltan; la ventana de recepción de físicos; y, para admin y dev, las evaluaciones vencidas que pasaron a captura tardía. Úsala cuando pregunten quién va atrasado, cómo va un evaluador o un departamento, o qué falta entregar.",
    parameters: {
      type: "OBJECT",
      properties: {
        modalidad: {
          type: "STRING",
          enum: ["semestrales", "mensuales"],
          description: "Semestrales (por defecto) o mensuales (contratos a prueba y no elegibles al semestre).",
        },
        departamento: { type: "STRING", description: "Departamento opcional; incluye la lista de pendientes." },
        evaluador: {
          type: "STRING",
          description: "Nombre parcial de un evaluador opcional; incluye sus departamentos y sus pendientes.",
        },
      },
    },
  },
  allowed: role => canAccessRoute(role, CUMPLIMIENTO_PATH),
  execute: async (args, { supabase, role }) => {
    const modo = args.modalidad === "mensuales" ? "mensuales" : "semestrales"
    const avance = await cargarAvanceEvaluaciones(supabase, modo)
    const { periodo, recepcion, personas, elegibles, resumen, responsables, generales, evaluaA, responsablesDe } = avance
    const filtro = filtrarAvance(
      avance,
      typeof args.departamento === "string" ? args.departamento : "",
      typeof args.evaluador === "string" ? args.evaluador : "",
    )
    const pct = (parte: number, total: number) => (total === 0 ? 0 : Math.round((parte / total) * 100))

    const avanceDe = (lista: EmpleadoCumplimiento[]) => {
      const pendientes = lista.filter(pendienteDeEntrega).length
      return {
        personas: lista.length,
        entregadas: lista.length - pendientes,
        pendientes,
        porcentaje_entregadas: pct(lista.length - pendientes, lista.length),
        fisicos_por_recibir: lista.filter(fisicoPorRecibir).length,
      }
    }

    const porDepto = new Map<string, EmpleadoCumplimiento[]>()
    for (const p of elegibles) {
      const key = departamentoDe(p)
      porDepto.set(key, [...(porDepto.get(key) ?? []), p])
    }

    const porDepartamento = [...porDepto]
      .filter(([depto]) => filtro.deptoVisible(depto))
      .map(([departamento, lista]) => ({ departamento, ...avanceDe(lista), evaluadores: responsablesDe(departamento) }))
      .sort((a, b) => a.porcentaje_entregadas - b.porcentaje_entregadas || b.pendientes - a.pendientes)

    const porEvaluador = [...responsables]
      .filter(([nombre]) => filtro.coincideEvaluador(nombre))
      .map(([nombre, deptos]) => {
        const lista = elegibles.filter(p => deptos.has(normalizar(departamentoDe(p))) && evaluaA(nombre, p))
        return { evaluador: nombre, departamentos: [...porDepto.keys()].filter(d => deptos.has(normalizar(d))), ...avanceDe(lista) }
      })
      .filter(e => e.personas > 0)
      .sort((a, b) => b.pendientes - a.pendientes || a.porcentaje_entregadas - b.porcentaje_entregadas)

    const firmantes = new Map<string, EmpleadoCumplimiento[]>()
    for (const p of elegibles) {
      if (p.estatus !== "auto" || !p.evaluadorNombre) continue
      firmantes.set(p.evaluadorNombre, [...(firmantes.get(p.evaluadorNombre) ?? []), p])
    }
    const firmadas = [...firmantes]
      .filter(([nombre]) => filtro.coincideEvaluador(nombre))
      .map(([nombre, lista]) => {
        const calificadas = lista.filter(p => typeof p.calificacionFinal === "number")
        return {
          evaluador: nombre,
          evaluaciones_firmadas: lista.length,
          fisicos_por_recibir: lista.filter(fisicoPorRecibir).length,
          promedio: calificadas.length
            ? Number((calificadas.reduce((s, p) => s + (p.calificacionFinal ?? 0), 0) / calificadas.length).toFixed(1))
            : null,
        }
      })
      .sort((a, b) => b.fisicos_por_recibir - a.fisicos_por_recibir || b.evaluaciones_firmadas - a.evaluaciones_firmadas)

    const ficha = (p: EmpleadoCumplimiento) => ({
      numero: p.numero,
      nombre: p.nombre,
      puesto: p.puesto,
      departamento: departamentoDe(p),
      origen: p.origen === "nuevo_ingreso" ? "Nuevo ingreso" : "Planta",
    })
    const LIMITE = 40

    // Captura tardía: la función de la base solo responde a admin y dev.
    let capturaTardia: Record<string, unknown> | null = null
    if (role === "admin" || role === "dev") {
      const { data, error } = await supabase.rpc("desempeno_regularizacion_pendientes")
      if (!error) {
        const vencidas = (data ?? []) as { nombre: string; puesto: string | null; periodo: string; fecha_limite: string; numero: string }[]
        capturaTardia = {
          total: vencidas.length,
          lista: vencidas.slice(0, filtro.filtrado ? LIMITE : 10).map(v => ({
            numero: v.numero, nombre: v.nombre, puesto: v.puesto, periodo: v.periodo, fecha_limite: v.fecha_limite,
          })),
        }
      }
    }

    if (filtro.filtrado && porDepartamento.length === 0 && porEvaluador.length === 0 && firmadas.length === 0) {
      return { periodo, error: "No encontré ese departamento o evaluador en el periodo." }
    }

    const ventana = getVentanaEntrega(periodo, recepcion)
    return {
      periodo,
      modalidad: modo,
      ventana_recepcion_fisicos: ventana
        ? {
          estado: ventana.estado,
          inicio: isoLocal(ventana.inicio),
          fin: isoLocal(ventana.fin),
          dias_para_cerrar: ventana.estado === "En curso" ? diasEntre(fechaHoyIso(), isoLocal(ventana.fin)) : null,
        }
        : null,
      resumen: {
        personas: resumen.total,
        entregadas: resumen.entregadas,
        pendientes: resumen.total - resumen.entregadas,
        porcentaje_entregadas: resumen.porcentajeEntregadas,
        fisicos_recibidos: resumen.fisicos,
        no_aplica: personas.length - elegibles.length,
      },
      por_departamento: porDepartamento,
      por_evaluador_responsable: porEvaluador,
      evaluadores_generales: [...generales],
      por_evaluador_que_firmo: firmadas.slice(0, 15),
      ...(filtro.filtrado && {
        pendientes: filtro.personas.filter(pendienteDeEntrega).slice(0, LIMITE).map(ficha),
        fisicos_por_recibir: filtro.personas.filter(fisicoPorRecibir).slice(0, LIMITE)
          .map(p => ({ ...ficha(p), evaluador: p.evaluadorNombre })),
      }),
      ...(capturaTardia && { captura_tardia: capturaTardia }),
      nota: "Las entregas manuales cuentan como entregadas. Los evaluadores responsables salen de los grupos de evaluadores de cada departamento. Para descargarlo, usa preparar_exportacion con el reporte cumplimiento_evaluaciones.",
    }
  },
}
