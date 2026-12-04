import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"
import { APROBADO_MIN, leerTodas, normalizar } from "./base"
import { buscarCursos } from "./cursos"

/**
 * Piezas comunes de las consultas de capacitación: catálogo de cursos (con duración y tipo), cómo
 * se liga un nombre libre (Plan Anual, DNC) a un curso, qué cursos exige el puesto de cada persona
 * y cuándo un curso cuenta como aprobado. Todas las consultas usan estas mismas reglas.
 */

export interface Curso {
  id: string
  name: string
  duration_hours: number | null
  tipo: string | null
}

export interface Empleado {
  id: string
  numero: string | null
  nombre: string
  puesto: string | null
  departamento: string | null
  area: string | null
  turno: string | null
  fecha_ingreso: string | null
}

export type EstadoCurso = "aprobado" | "reprobado" | "pendiente"

export const cargarCursos = (supabase: SupabaseClient) =>
  leerTodas<Curso>(supabase, "courses", "id, name, duration_hours, tipo")

export const esInduccion = (curso: Pick<Curso, "tipo">) => normalizar(curso.tipo ?? "").includes("induccion")

/**
 * Curso del catálogo para un nombre escrito a mano: primero el nombre exacto o un alias registrado
 * al cargar cursos; si no, una sola coincidencia por nombre. Si hay varias o ninguna, null.
 */
export function vincularCurso(nombre: string, cursos: readonly Curso[], alias: ReadonlyMap<string, string>): Curso | null {
  const clave = normalizar(nombre)
  const exacto = cursos.find(c => normalizar(c.name) === clave)
  if (exacto) return exacto
  const porAlias = alias.get(clave)
  if (porAlias) return cursos.find(c => c.id === porAlias) ?? null
  const parecidos = buscarCursos(cursos, nombre)
  return parecidos.length === 1 ? parecidos[0] : null
}

export async function cargarAlias(supabase: SupabaseClient): Promise<Map<string, string>> {
  const filas = await leerTodas<{ alias: string; course_id: string }>(supabase, "course_aliases", "alias, course_id")
  return new Map(filas.map(f => [normalizar(f.alias), f.course_id]))
}

/**
 * Plantilla con los cursos que exige el puesto de cada persona (puesto dentro de su departamento,
 * como en Cursos y Cumplimiento). Quien no tiene puesto de catálogo no tiene cursos exigidos.
 */
export async function cargarPlantillaConRequeridos(supabase: SupabaseClient) {
  const [empleados, departamentos, puestos, puestoCursos] = await Promise.all([
    leerTodas<Empleado>(supabase, "employees", "id, numero, nombre, puesto, departamento, area, turno, fecha_ingreso"),
    leerTodas<{ id: string; name: string }>(supabase, "departments", "id, name"),
    leerTodas<{ id: string; name: string; department_id: string }>(supabase, "positions", "id, name, department_id"),
    leerTodas<{ position_id: string; course_id: string }>(supabase, "position_courses", "position_id, course_id"),
  ])
  const deptoPorClave = new Map(departamentos.map(d => [normalizar(d.name), d]))
  const puestoPorClave = new Map(puestos.map(p => [`${normalizar(p.name)}|${p.department_id}`, p]))
  const cursosDePuesto = new Map<string, Set<string>>()
  for (const pc of puestoCursos) cursosDePuesto.set(pc.position_id, (cursosDePuesto.get(pc.position_id) ?? new Set()).add(pc.course_id))

  const requeridos = new Map<string, Set<string>>()
  const departamentoDe = new Map<string, string>()
  for (const e of empleados) {
    const depto = e.departamento ? deptoPorClave.get(normalizar(e.departamento)) : undefined
    if (!depto) continue
    departamentoDe.set(e.id, depto.name)
    const puesto = e.puesto ? puestoPorClave.get(`${normalizar(e.puesto)}|${depto.id}`) : undefined
    const cursos = puesto ? cursosDePuesto.get(puesto.id) : undefined
    if (cursos?.size) requeridos.set(e.id, cursos)
  }
  return { empleados, requeridos, departamentoDe }
}

/** Registros de cursos agrupados por persona y curso: la mejor calificación de cada uno. */
export function mapaDeTomados(filas: readonly { employee_id: string | null; course_id: string | null; calificacion: number | null }[]) {
  const tomados = new Map<string, Map<string, number | null>>()
  for (const f of filas) {
    if (!f.employee_id || !f.course_id) continue
    const porCurso = tomados.get(f.employee_id) ?? new Map<string, number | null>()
    const previa = porCurso.get(f.course_id)
    if (previa === undefined || (f.calificacion ?? -1) > (previa ?? -1)) porCurso.set(f.course_id, f.calificacion)
    tomados.set(f.employee_id, porCurso)
  }
  return tomados
}

/** Aprobado con 7 o más en algún registro; tomado sin llegar a 7 (o sin calificación) cuenta como reprobado. */
export function estadoDe(tomados: ReadonlyMap<string, ReadonlyMap<string, number | null>>, empleadoId: string, cursoId: string): EstadoCurso {
  const calificacion = tomados.get(empleadoId)?.get(cursoId)
  if (calificacion === undefined) return "pendiente"
  return calificacion !== null && calificacion >= APROBADO_MIN ? "aprobado" : "reprobado"
}

export const NOMBRE_MES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"] as const

/** "2026-12" → { anio, mes }; inválido → null. */
export function leerMes(valor: unknown): { anio: number; mes: number } | null {
  const m = typeof valor === "string" ? /^(\d{4})-(\d{1,2})$/.exec(valor.trim()) : null
  if (!m) return null
  const anio = Number(m[1])
  const mes = Number(m[2])
  return mes >= 1 && mes <= 12 ? { anio, mes } : null
}

export const rangoDelMes = (anio: number, mes: number) => ({
  desde: `${anio}-${String(mes).padStart(2, "0")}-01`,
  hasta: mes === 12 ? `${anio + 1}-01-01` : `${anio}-${String(mes + 1).padStart(2, "0")}-01`,
})
