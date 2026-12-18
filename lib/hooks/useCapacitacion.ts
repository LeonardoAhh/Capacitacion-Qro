import { useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { isPassingCourseGrade } from '@/lib/capacitacion/utils'
import { fetchAllRows } from '@/lib/supabase/fetchAll'
import { describeSupabaseError } from "@/lib/supabase/errors"
import { fechasDeIngreso } from "@/lib/hooks/useNuevoIngreso"
import { invalidarCatalogoOrganizacional } from "@/lib/catalogos/organizacion-base"
import type { TipoDesempeno } from "@/lib/catalogos/desempeno"

interface PositionCourseSummary {
  courseId: string
  courseName: string
  course: { name: string; tipo: string | null } | null
  orderIndex: number
}

interface PositionRequiredCacheEntry {
  positionFound: boolean
  positionName: string | null
  requiredCourses: PositionCourseSummary[]
}

type PositionNestedRow = {
  id: string
  name: string
  department: { id: string; name: string } | { id: string; name: string }[] | null
  position_courses: Array<{
    course_id: string
    order_index: number
    course: { id: string; name: string; tipo: string | null } | { id: string; name: string; tipo: string | null }[] | null
  }> | null
}

const POSITION_COURSES_TTL_MS = 60_000
const positionCoursesCache = new Map<string, { value: PositionRequiredCacheEntry; at: number }>()
const positionCoursesInflight = new Map<string, Promise<PositionRequiredCacheEntry>>()
let positionCacheAuthRegistered = false

function ensurePositionCacheAuthReset() {
  if (positionCacheAuthRegistered || typeof window === 'undefined') return
  positionCacheAuthRegistered = true
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') {
      positionCoursesCache.clear()
      positionCoursesInflight.clear()
    }
  })
}

async function getPositionRequiredCourses(
  positionName: string,
  deptKey: string,
  cacheKey: string,
): Promise<PositionRequiredCacheEntry> {
  ensurePositionCacheAuthReset()
  const cached = positionCoursesCache.get(cacheKey)
  if (cached && Date.now() - cached.at < POSITION_COURSES_TTL_MS) {
    return cached.value
  }
  const inflight = positionCoursesInflight.get(cacheKey)
  if (inflight) return inflight

  const request = (async (): Promise<PositionRequiredCacheEntry> => {
    const { data, error } = await supabase
      .from('positions')
      .select('id, name, department:departments(id, name), position_courses(course_id, order_index, course:courses(id, name, tipo))')
      .ilike('name', positionName)
    if (error) throw new Error(error.message)

    const rows = (data ?? []) as unknown as PositionNestedRow[]
    if (rows.length === 0) {
      return { positionFound: false, positionName: null, requiredCourses: [] }
    }

    let matched = deptKey
      ? rows.find(row => {
          const dept = Array.isArray(row.department) ? row.department[0] : row.department
          return dept?.name?.trim().toLocaleLowerCase('es-MX') === deptKey
        })
      : rows[0]

    if (!matched) {
      matched = rows.reduce((best, row) =>
        (row.position_courses?.length ?? 0) > (best.position_courses?.length ?? 0) ? row : best
      )
    }

    const requiredCourses: PositionCourseSummary[] = [...(matched.position_courses ?? [])]
      .sort((a, b) => a.order_index - b.order_index)
      .map(rc => {
        const courseObj = Array.isArray(rc.course) ? (rc.course[0] ?? null) : rc.course
        return {
          courseId: rc.course_id,
          courseName: courseObj?.name ?? '—',
          course: courseObj ? { name: courseObj.name, tipo: courseObj.tipo } : null,
          orderIndex: rc.order_index,
        }
      })

    const value: PositionRequiredCacheEntry = {
      positionFound: true,
      positionName: matched.name,
      requiredCourses,
    }
    positionCoursesCache.set(cacheKey, { value, at: Date.now() })
    return value
  })().finally(() => {
    positionCoursesInflight.delete(cacheKey)
  })

  positionCoursesInflight.set(cacheKey, request)
  return request
}

// ─────────────────────────────────────────────────────────────────────────────
// Interfaces – catálogo
// ─────────────────────────────────────────────────────────────────────────────

export interface Department {
  id: string
  name: string
  created_at: string
}

/** Se emite en `window` (detail: id del puesto) al asignar cursos desde las acciones rápidas. */
export const PUESTO_CURSOS_EVENT = 'plantilla:puesto-cursos'

export interface Position {
  id: string
  name: string
  department_id: string
  department?: { name: string }
  /** Tipo de evaluación de desempeño; null = se deduce del nombre (getTipoDesempenoByPuesto). */
  tipo_desempeno?: TipoDesempeno | null
  created_at: string
}

export interface Course {
  id: string
  name: string
  tipo: string | null
  duration_hours: number | null
  created_at: string
}

export interface PositionCourse {
  id: string
  position_id: string
  course_id: string
  order_index: number
  course: { name: string; tipo: string | null }
}

// ─────────────────────────────────────────────────────────────────────────────
// Interfaces – historial
// ─────────────────────────────────────────────────────────────────────────────

/** Datos de la baja al eliminar de Plantilla: fecha, motivo del catálogo y detalle libre. */
export interface BajaEmpleado {
  fecha: string
  /** Detalle libre (opcional). */
  motivo: string
  /** Motivo del catálogo motivos_baja. */
  motivoId: string
}

/** Datos que solo guarda Plantilla (el seguimiento de ingreso no los tiene): género y transporte. */
export type DatosSoloPlantilla = TransporteEmpleado & { genero?: "Hombre" | "Mujer" | null }

/** Ruta del empleado; se captura en Plantilla y la usa Reclutamiento › Rutas. */
export interface TransporteEmpleado {
  ruta?: string | null
  parada?: string | null
  colonia?: string | null
  clave_horario?: string | null
}

export interface Employee {
  id: string
  numero: string | null
  nombre: string
  puesto: string | null
  departamento: string | null
  area: string | null
  turno: string | null
  fecha_ingreso: string | null
  jefe_directo: string | null
  evaluacion_desempeno: string | null
  fecha_nacimiento?: string | null
  email?: string | null
  /** Hombre / Mujer: decide su zona de lockers en Producción y Mantenimiento (lib/lockers-zonas.ts). */
  genero?: "Hombre" | "Mujer" | null
  /** Quién lo reclutó (catálogo reclutadores). */
  reclutador_id?: string | null
  /** Transporte (Reclutamiento › Rutas): "N/A" = no usa transporte. */
  ruta?: string | null
  parada?: string | null
  colonia?: string | null
  clave_horario?: string | null
  created_at: string
}

export interface EmployeeCourse {
  id: string
  employee_id: string
  course_id: string | null
  raw_course_name: string
  fecha_aplicacion: string | null
  calificacion: number | null
  created_at?: string | null
  course?: { name: string; tipo: string | null } | null
}

export interface CourseProgress {
  courseId: string
  courseName: string
  orderIndex: number
  status: 'aprobado' | 'reprobado' | 'pendiente'
  calificacion: number | null
  fechaAplicacion: string | null
  course?: { name: string; tipo: string | null } | null
}

export interface EmployeeProgress {
  positionFound: boolean
  positionName: string | null
  totalRequired: number
  aprobados: number
  reprobados: number
  pendientes: number
  courses: CourseProgress[]
}

export interface CourseAlias {
  id: string
  alias: string
  course_id: string
  course?: { name: string; tipo: string | null }
}

export interface HistorialRawRecord {
  'N.N': string
  'NOMBRE': string
  'PUESTO': string
  'DEPARTAMENTO': string
  'ÁREA': string
  'TURNO': string
  'FECHA DE INGRESO': string
  'JEFE DIRECTO': string
  'CURSO TOMADO': string
  'FECHA DE APLICACIÓN': string
  'CALIFICACIÓN': string
  [key: string]: string
}

export type MatchStatus = 'exact' | 'alias' | 'approximate' | 'unknown'

export interface CourseMatch {
  rawName: string
  normalizedName: string
  status: MatchStatus
  suggestedCourseId: string | null
  suggestedCourseName: string | null
  confidence: number          // 0–1
  resolvedCourseId: string | null
  createNew: boolean
}

export interface HistorialPreview {
  totalRecords: number
  uniqueEmployees: number
  matches: CourseMatch[]
  rawRecords: HistorialRawRecord[]
  catalogSnapshot: Course[]   // catálogo al momento del análisis
}

// ─────────────────────────────────────────────────────────────────────────────
// Utilidades de matching (puras, sin estado)
// ─────────────────────────────────────────────────────────────────────────────

/** Normaliza un nombre de curso: mayúsculas, sin acentos, sin puntuación. */
export function normalizeCourseName(s: string): string {
  return s
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')   // quita acentos
    .replace(/[^A-Z0-9\s]/g, ' ')      // quita puntuación
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Devuelve un solo intento por empleado y curso, conservando el de fecha más
 * reciente. El nombre canónico permite unir variantes importadas con distinto
 * raw_course_name que apuntan al mismo curso.
 */
export function getLatestEmployeeCourseAttempts(courseHistory: EmployeeCourse[]): EmployeeCourse[] {
  const latestByEmployeeAndCourse = new Map<string, EmployeeCourse>()

  for (const attempt of courseHistory) {
    const displayName = attempt.course?.name ?? attempt.raw_course_name
    const normalizedName = normalizeCourseName(displayName)
    const courseKey = normalizedName || attempt.course_id || attempt.id
    const key = `${attempt.employee_id}|${courseKey}`
    const current = latestByEmployeeAndCourse.get(key)

    const attemptDate = attempt.fecha_aplicacion ?? ''
    const currentDate = current?.fecha_aplicacion ?? ''
    const attemptCreatedAt = attempt.created_at ?? ''
    const currentCreatedAt = current?.created_at ?? ''

    if (
      !current ||
      attemptDate > currentDate ||
      (attemptDate === currentDate && attemptCreatedAt > currentCreatedAt)
    ) {
      latestByEmployeeAndCourse.set(key, attempt)
    }
  }

  return Array.from(latestByEmployeeAndCourse.values()).sort((a, b) => {
    const dateComparison = (b.fecha_aplicacion ?? '').localeCompare(a.fecha_aplicacion ?? '')
    if (dateComparison !== 0) return dateComparison
    return (b.created_at ?? '').localeCompare(a.created_at ?? '')
  })
}

/**
 * Detecta si un nombre normalizado parece un código estructurado.
 * Ejemplos: "NOM-006-STPS-2014", "PR-ASC-027", "ISO 9001:2015", "NOM-035-STPS-2018"
 * Para estos, el Dice produce falsos positivos porque comparten prefijo/sufijo.
 * Regla: contiene al menos un bloque de 2+ dígitos Y guiones o tiene patrón tipo sigla.
 */
function isCodeLike(s: string): boolean {
  // Tiene dígitos agrupados (≥2 consecutivos) Y guiones: NOM-006-STPS-2014, PR-ASC-027
  if (/\d{2,}/.test(s) && /-/.test(s)) return true
  // Empieza con sigla conocida seguida de número: ISO9001, QS9000
  if (/^(NOM|ISO|PR|QS|AS|IATF|VDA|OHSAS|IEC)\s*[-:]?\s*\d/.test(s)) return true
  return false
}

function bigrams(s: string): Set<string> {
  const result = new Set<string>()
  for (let i = 0; i < s.length - 1; i++) result.add(s.slice(i, i + 2))
  return result
}

/** Coeficiente de Dice sobre bigramas. Rango 0–1. */
export function diceCoefficient(a: string, b: string): number {
  if (a === b) return 1
  if (a.length < 2 || b.length < 2) return 0
  const ba = bigrams(a)
  const bb = bigrams(b)
  let intersection = 0
  for (const bg of ba) if (bb.has(bg)) intersection++
  return (2 * intersection) / (ba.size + bb.size)
}

export function matchCourse(rawName: string, catalog: Course[], aliases: CourseAlias[]): CourseMatch {
  const norm = normalizeCourseName(rawName)
  const isCode = isCodeLike(norm)

  // 1. Alias conocido (variante ya aprendida) — siempre válido
  const alias = aliases.find(a => a.alias === norm)
  if (alias) {
    return {
      rawName, normalizedName: norm,
      status: 'alias',
      suggestedCourseId: alias.course_id,
      suggestedCourseName: alias.course?.name ?? null,
      confidence: 1,
      resolvedCourseId: alias.course_id,
      createNew: false,
    }
  }

  // 2. Coincidencia exacta normalizada — siempre válida
  const exact = catalog.find(c => normalizeCourseName(c.name) === norm)
  if (exact) {
    return {
      rawName, normalizedName: norm,
      status: 'exact',
      suggestedCourseId: exact.id,
      suggestedCourseName: exact.name,
      confidence: 1,
      resolvedCourseId: exact.id,
      createNew: false,
    }
  }

  // 3. Fuzzy: solo para nombres que NO son códigos estructurados
  //    Para NOMs, PRs, ISOs, etc. un Dice alto no garantiza que sean el mismo curso
  if (!isCode) {
    let best: Course | null = null
    let bestScore = 0
    for (const c of catalog) {
      // Tampoco comparar contra un catálogo que sea código si el raw no lo es
      if (isCodeLike(normalizeCourseName(c.name))) continue
      const score = diceCoefficient(norm, normalizeCourseName(c.name))
      if (score > bestScore) { bestScore = score; best = c }
    }

    if (bestScore >= 0.65 && best) {
      return {
        rawName, normalizedName: norm,
        status: 'approximate',
        suggestedCourseId: best.id,
        suggestedCourseName: best.name,
        confidence: bestScore,
        resolvedCourseId: best.id,
        createNew: false,
      }
    }
  }

  // 4. Sin coincidencia: se creará como nuevo curso por defecto
  return {
    rawName, normalizedName: norm,
    status: 'unknown',
    suggestedCourseId: null,
    suggestedCourseName: null,
    confidence: 0,
    resolvedCourseId: null,
    createNew: true,
  }
}

/** Convierte DD/MM/YYYY → YYYY-MM-DD para Supabase DATE. */
function parseDate(s: string): string | null {
  if (!s?.trim()) return null
  const parts = s.trim().split('/')
  if (parts.length === 3 && parts[2].length === 4) {
    return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`
  }
  return null
}

// ─────────────────────────────────────────────────────────────────────────────
// Hook
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Si la persona tiene seguimiento de ingreso, le pasa los datos editados en Plantilla. Un cambio de
 * fecha de ingreso recalcula sus fechas de evaluación, contrato y RG. Devuelve false si falló.
 */
async function sincronizarNuevoIngreso(
  numero: string,
  data: {
    nombre: string
    puesto: string | null
    departamento: string | null
    area: string | null
    turno: string | null
    fecha_ingreso: string | null
    jefe_directo: string | null
    fecha_nacimiento?: string | null
    email?: string | null
  },
): Promise<boolean> {
  const { data: ingreso, error } = await supabase
    .from('nuevo_ingreso')
    .select('id, fecha_ingreso')
    .eq('numero', numero)
    .maybeSingle()
  if (error) return false
  if (!ingreso) return true
  const nuevaFecha = data.fecha_ingreso && data.fecha_ingreso !== ingreso.fecha_ingreso ? data.fecha_ingreso : null
  const { error: updateError } = await supabase
    .from('nuevo_ingreso')
    .update({
      nombre: data.nombre,
      puesto: data.puesto,
      departamento: data.departamento,
      area: data.area,
      turno: data.turno,
      // En el seguimiento de ingreso el jefe directo se llama "jefe de área".
      jefe_area: data.jefe_directo,
      ...(data.fecha_nacimiento !== undefined ? { fecha_nacimiento: data.fecha_nacimiento } : {}),
      ...(data.email !== undefined ? { email: data.email } : {}),
      ...(nuevaFecha ? { fecha_ingreso: nuevaFecha, ...fechasDeIngreso(nuevaFecha, data.departamento) } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('id', ingreso.id)
  return !updateError
}

// Lecturas sin estado del hook: también las usan el asistente y los reportes fuera de React.

export async function fetchPositionsBase(departmentId?: string): Promise<Position[]> {
  let query = supabase.from('positions').select('*, department:departments(name)').order('name')
  if (departmentId) query = query.eq('department_id', departmentId)
  const { data, error } = await query
  if (error) throw error
  return (data ?? []) as Position[]
}

export async function fetchCoursesBase(): Promise<Course[]> {
  const { data, error } = await supabase.from('courses').select('*').order('name')
  if (error) throw error
  return data ?? []
}

export async function fetchAllPositionCoursesBase(coursesCatalog?: Course[]): Promise<PositionCourse[]> {
  if (coursesCatalog && coursesCatalog.length > 0) {
    const courseMap = new Map(coursesCatalog.map(c => [c.id, { name: c.name, tipo: c.tipo }]))
    const rows = await fetchAllRows<{
      id: string
      position_id: string
      course_id: string
      order_index: number
    }>((from, to, withCount) =>
      supabase
        .from('position_courses')
        .select('id, position_id, course_id, order_index', withCount ? { count: 'exact' } : undefined)
        .order('id')
        .range(from, to),
    )
    return rows.map(row => ({
      ...row,
      course: courseMap.get(row.course_id) ?? { name: '', tipo: null },
    }))
  }
  return fetchAllRows<PositionCourse>(
    (from, to, withCount) => supabase
      .from('position_courses')
      .select('id, position_id, course_id, order_index, course:courses(name, tipo)', withCount ? { count: 'exact' } : undefined)
      .order('id')
      .range(from, to),
  )
}

export async function fetchAllEmployeeCoursesBase(coursesCatalog?: Course[]): Promise<EmployeeCourse[]> {
  if (coursesCatalog && coursesCatalog.length > 0) {
    const courseMap = new Map(coursesCatalog.map(c => [c.id, { name: c.name, tipo: c.tipo }]))
    const rows = await fetchAllRows<Omit<EmployeeCourse, 'course'>>((from, to, withCount) =>
      supabase
        .from('employee_courses')
        .select('id, employee_id, course_id, raw_course_name, fecha_aplicacion, calificacion, created_at', withCount ? { count: 'exact' } : undefined)
        // Solo la plantilla actual: los cursos de empleados borrados se conservan para los indicadores.
        .not('employee_id', 'is', null)
        .order('id')
        .range(from, to),
    )
    return rows.map(row => ({
      ...row,
      course: row.course_id ? (courseMap.get(row.course_id) ?? null) : null,
    }))
  }
  return fetchAllRows<EmployeeCourse>(
    (from, to, withCount) => supabase
      .from('employee_courses')
      .select('id, employee_id, course_id, raw_course_name, fecha_aplicacion, calificacion, created_at, course:courses(name, tipo)', withCount ? { count: 'exact' } : undefined)
      // Solo la plantilla actual: los cursos de empleados borrados se conservan para los indicadores.
      .not('employee_id', 'is', null)
      .order('id')
      .range(from, to),
  )
}

export async function fetchEmployeesBase(): Promise<Employee[]> {
  const { data, error } = await supabase.from('employees').select('*').order('nombre')
  if (error) throw new Error(error.message ?? JSON.stringify(error))
  return data ?? []
}

export function useCapacitacion() {
  const [importing, setImporting] = useState(false)
  const [importError, setImportError] = useState<string | null>(null)
  const [matchingHistorial, setMatchingHistorial] = useState(false)
  const [matchError, setMatchError] = useState<string | null>(null)

  // ── Fetch helpers ─────────────────────────────────────────────────────────

  const fetchDepartments = async (): Promise<Department[]> => {
    const { data, error } = await supabase.from('departments').select('*').order('name')
    if (error) throw error
    return data ?? []
  }

  const fetchPositions = fetchPositionsBase

  const fetchCourses = fetchCoursesBase

  const fetchPositionCourses = async (positionId: string): Promise<PositionCourse[]> => {
    return fetchAllRows<PositionCourse>(
      (from, to) => supabase
        .from('position_courses')
        .select('id, position_id, course_id, order_index, course:courses(name, tipo)')
        .eq('position_id', positionId)
        .order('order_index')
        .order('id')
        .range(from, to),
    )
  }

  const fetchAllPositionCourses = fetchAllPositionCoursesBase

  const fetchAllEmployeeCourses = fetchAllEmployeeCoursesBase

  const fetchCourseAliases = async (): Promise<CourseAlias[]> => {
    const { data, error } = await supabase
      .from('course_aliases')
      .select('*, course:courses(name, tipo)')
    if (error) throw error
    return (data ?? []) as unknown as CourseAlias[]
  }

  const fetchEmployees = fetchEmployeesBase

  const fetchEmployeeCourses = async (employeeId: string): Promise<EmployeeCourse[]> => {
    return fetchAllRows<EmployeeCourse>(
      (from, to) => supabase
        .from('employee_courses')
        .select('id, employee_id, course_id, raw_course_name, fecha_aplicacion, calificacion, created_at, course:courses(name, tipo)')
        .eq('employee_id', employeeId)
        .order('fecha_aplicacion', { ascending: false, nullsFirst: false })
        .order('id')
        .range(from, to),
    )
  }

  // ── Historial: análisis con fuzzy matching ────────────────────────────────

  const parseHistorial = async (raw: HistorialRawRecord[]): Promise<HistorialPreview> => {
    setMatchingHistorial(true)
    setMatchError(null)
    try {
      const [catalog, aliases] = await Promise.all([fetchCourses(), fetchCourseAliases()])

      const uniqueEmployees = new Set<string>()
      const seenCourseNames = new Set<string>()
      const matches: CourseMatch[] = []

      for (const r of raw) {
        const nombre = r['NOMBRE']?.trim()
        if (nombre) uniqueEmployees.add(nombre)
        const curso = r['CURSO TOMADO']?.trim()
        if (curso && !seenCourseNames.has(curso)) {
          seenCourseNames.add(curso)
          matches.push(matchCourse(curso, catalog, aliases))
        }
      }

      return {
        totalRecords: raw.length,
        uniqueEmployees: uniqueEmployees.size,
        matches,
        rawRecords: raw,
        catalogSnapshot: catalog,
      }
    } catch (err) {
      const msg = describeSupabaseError(err, 'No se pudo revisar el historial')
      setMatchError(msg)
      throw err
    } finally {
      setMatchingHistorial(false)
    }
  }

  // ── Historial: importación con resoluciones del usuario ───────────────────

  const importHistorial = async (
    preview: HistorialPreview,
    matches: CourseMatch[],
  ): Promise<{ success: boolean; error?: string }> => {
    setImporting(true)
    setImportError(null)
    try {
      // Copia mutable para actualizar IDs de cursos nuevos
      const matchMap = new Map(matches.map(m => [m.rawName, { ...m }]))

      // 1. Crear cursos nuevos (los que el usuario decidió no mapear)
      const newCourseMatches = matches.filter(m => m.createNew)
      if (newCourseMatches.length > 0) {
        const { data: newCourses, error } = await supabase
          .from('courses')
          .upsert(newCourseMatches.map(m => ({ name: m.rawName })), { onConflict: 'name' })
          .select('id, name')
        if (error) throw error
        newCourses?.forEach(c => {
          const m = matchMap.get(c.name)
          if (m) m.resolvedCourseId = c.id
        })
      }

      // 2. Upsert empleados (deduplicados por nombre)
      const uniqueEmpMap = new Map<string, HistorialRawRecord>()
      for (const r of preview.rawRecords) {
        const nombre = r['NOMBRE']?.trim()
        if (nombre && !uniqueEmpMap.has(nombre)) uniqueEmpMap.set(nombre, r)
      }

      const { data: empData, error: empError } = await supabase
        .from('employees')
        .upsert(
          Array.from(uniqueEmpMap.values()).map(r => ({
            numero: r['N.N']?.trim() || null,
            nombre: r['NOMBRE'].trim(),
            puesto: r['PUESTO']?.trim() || null,
            departamento: r['DEPARTAMENTO']?.trim() || null,
            area: r['ÁREA']?.trim() || null,
            turno: r['TURNO']?.trim() || null,
            fecha_ingreso: parseDate(r['FECHA DE INGRESO']),
            jefe_directo: r['JEFE DIRECTO']?.trim() || null,
          })),
          { onConflict: 'nombre' },
        )
        .select('id, nombre')
      if (empError) throw empError

      const empIdMap = new Map(empData?.map(e => [e.nombre, e.id]) ?? [])

      // 3. Insertar historial de cursos
      const ecRecords = preview.rawRecords
        .filter(r => r['NOMBRE']?.trim() && r['CURSO TOMADO']?.trim())
        .map(r => {
          const nombre = r['NOMBRE'].trim()
          const rawCourse = r['CURSO TOMADO'].trim()
          const employeeId = empIdMap.get(nombre)
          const m = matchMap.get(rawCourse)
          if (!employeeId) return null
          return {
            employee_id: employeeId,
            course_id: m?.resolvedCourseId ?? null,
            raw_course_name: rawCourse,
            fecha_aplicacion: parseDate(r['FECHA DE APLICACIÓN']),
            calificacion: (() => {
              const c = r['CALIFICACIÓN'] ? parseInt(r['CALIFICACIÓN']) : null;
              if (c === null || isNaN(c)) return null;
              if (c > 10) return Math.round(c / 10);
              return Math.min(10, Math.max(0, c));
            })(),
          }
        })
        .filter((r): r is NonNullable<typeof r> => r !== null)

      if (ecRecords.length > 0) {
        const { error: ecError } = await supabase
          .from('employee_courses')
          .upsert(ecRecords, { onConflict: 'employee_id,raw_course_name', ignoreDuplicates: true })
        if (ecError) throw ecError
      }

      // 4. Guardar alias para futuras importaciones
      //    (aproximados confirmados y desconocidos asignados a un curso existente)
      const aliasesToSave = matches
        .filter(m => !m.createNew && m.resolvedCourseId && m.status !== 'exact')
        .map(m => ({ alias: m.normalizedName, course_id: m.resolvedCourseId! }))
      if (aliasesToSave.length > 0) {
        await supabase
          .from('course_aliases')
          .upsert(aliasesToSave, { onConflict: 'alias', ignoreDuplicates: true })
      }

      return { success: true }
    } catch (err) {
      const msg = describeSupabaseError(err, 'No se pudo importar el historial')
      setImportError(msg)
      return { success: false, error: msg }
    } finally {
      setImporting(false)
    }
  }

  // ── Progreso: cursos requeridos vs tomados ────────────────────────────────

  const fetchEmployeeProgress = async (
    employee: Employee,
    courseHistoryPromise?: Promise<EmployeeCourse[]>,
  ): Promise<EmployeeProgress> => {
    const empty: EmployeeProgress = {
      positionFound: false, positionName: null,
      totalRequired: 0, aprobados: 0, reprobados: 0, pendientes: 0, courses: [],
    }
    if (!employee.puesto) return empty

    const positionName = employee.puesto.trim()
    const deptKey = employee.departamento?.trim().toLocaleLowerCase("es-MX") ?? ""
    const cacheKey = `${positionName.toLocaleLowerCase("es-MX")}|${deptKey}`

    const [positionEntry, courseHistory] = await Promise.all([
      getPositionRequiredCourses(positionName, deptKey, cacheKey),
      courseHistoryPromise ?? fetchEmployeeCourses(employee.id),
    ])

    if (!positionEntry.positionFound) return empty
    if (positionEntry.requiredCourses.length === 0) {
      return { ...empty, positionFound: true, positionName: positionEntry.positionName }
    }

    // La consulta viene de la fecha más nueva a la más antigua. Conservamos
    // la primera fila de cada curso para que el progreso refleje el último
    // intento, incluso si existen variantes de raw_course_name en la tabla.
    const takenMap = new Map<string, EmployeeCourse>()
    for (const taken of courseHistory) {
      if (taken.course_id && !takenMap.has(taken.course_id)) {
        takenMap.set(taken.course_id, taken)
      }
    }

    const courses: CourseProgress[] = positionEntry.requiredCourses.map(rc => {
      const taken = takenMap.get(rc.courseId)
      const cal = taken?.calificacion ?? null
      let status: CourseProgress['status']
      if (taken == null) status = 'pendiente'
      else if (cal != null && isPassingCourseGrade(cal)) status = 'aprobado'
      else status = 'reprobado'

      return {
        courseId: rc.courseId,
        courseName: rc.courseName,
        course: rc.course,
        orderIndex: rc.orderIndex,
        status,
        calificacion: cal,
        fechaAplicacion: taken?.fecha_aplicacion ?? null,
      }
    })

    const aprobados = courses.filter(c => c.status === 'aprobado').length
    const reprobados = courses.filter(c => c.status === 'reprobado').length
    const pendientes = courses.filter(c => c.status === 'pendiente').length

    return {
      positionFound: true,
      positionName: positionEntry.positionName,
      totalRequired: courses.length,
      aprobados, reprobados, pendientes,
      courses,
    }
  }

  // ── Borrar historial completo ─────────────────────────────────────────────

  const clearHistorial = async (): Promise<{ success: boolean; error?: string }> => {
    setImporting(true)
    setImportError(null)
    try {
      // employee_courses primero (FK a employees)
      const { error: ecError } = await supabase
        .from('employee_courses')
        .delete()
        .gte('created_at', '1970-01-01')   // condición siempre verdadera
      if (ecError) throw new Error(ecError.message)

      const { error: empError } = await supabase
        .from('employees')
        .delete()
        .gte('created_at', '1970-01-01')
      if (empError) throw new Error(empError.message)

      return { success: true }
    } catch (err) {
      const msg = describeSupabaseError(err, 'No se pudo borrar el historial')
      setImportError(msg)
      return { success: false, error: msg }
    } finally {
      setImporting(false)
    }
  }

  // ── Borrar empleado de todo el sistema ───────────────────────────────────

  /**
   * Baja del empleado: guarda la baja (para los indicadores de Reclutamiento) y borra su seguimiento
   * de promoción, el de ingreso y al empleado, todo en una sola operación (dar_de_baja_empleado).
   * Sus cursos se conservan sin vínculo (employee_id en NULL) para los indicadores.
   */
  const deleteEmployee = async (
    employeeId: string,
    baja: BajaEmpleado,
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const { error } = await supabase.rpc('dar_de_baja_empleado', {
        p_employee_id: employeeId,
        p_fecha_baja: baja.fecha,
        p_motivo: baja.motivo,
        p_motivo_baja_id: baja.motivoId,
      })
      if (error) throw error
      return { success: true }
    } catch (err) {
      const msg = describeSupabaseError(err, 'No se pudo dar de baja al empleado')
      return { success: false, error: msg }
    }
  }

  const migrateGrades = async (updates: { id: string; calificacion: number | null }[]) => {
    try {
      const { error } = await supabase
        .from('employee_courses')
        .upsert(updates, { onConflict: 'id' })
      if (error) throw error
      return { success: true }
    } catch (err) {
      return { success: false, error: describeSupabaseError(err, 'Algo salió mal') }
    }
  }

  // ── Crear empleado manualmente con cursos ────────────────────────────────

  const updateEmployee = async (
    employeeId: string,
    data: {
      nombre: string
      puesto: string | null
      departamento: string | null
      area: string | null
      turno: string | null
      fecha_ingreso: string | null
      jefe_directo: string | null
      fecha_nacimiento?: string | null
      email?: string | null
      reclutador_id?: string | null
      genero?: "Hombre" | "Mujer" | null
    } & TransporteEmpleado
  ): Promise<{ success: boolean; error?: string; aviso?: string }> => {
    try {
      const { data: actualizado, error } = await supabase
        .from('employees')
        .update(data)
        .eq('id', employeeId)
        .select('numero')
        .single()
      if (error) throw new Error(error.message)
      const sincronizado = actualizado?.numero ? await sincronizarNuevoIngreso(actualizado.numero, data) : true
      return { success: true, aviso: sincronizado ? undefined : 'No se pudo actualizar su seguimiento de ingreso' }
    } catch (err) {
      const msg = describeSupabaseError(err, 'No se pudo actualizar el empleado')
      return { success: false, error: msg }
    }
  }

  // ── Asignar / quitar curso de puesto ─────────────────────────────────────

  /**
   * Asigna varios cursos a un puesto en una sola inserción, al final de su orden (desde
   * `firstOrderIndex`). Avisa con PUESTO_CURSOS_EVENT para que Plantilla y la página del puesto
   * vuelvan a leer sus cursos.
   */
  const addCoursesToPosition = async (
    positionId: string,
    courseIds: string[],
    firstOrderIndex: number,
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const { error } = await supabase
        .from('position_courses')
        .insert(courseIds.map((courseId, index) => ({ position_id: positionId, course_id: courseId, order_index: firstOrderIndex + index })))
      if (error) throw new Error(error.message)
      window.dispatchEvent(new CustomEvent(PUESTO_CURSOS_EVENT, { detail: positionId }))
      return { success: true }
    } catch (err) {
      return { success: false, error: describeSupabaseError(err, 'No se pudieron asignar los cursos') }
    }
  }

  const removeCourseFromPosition = async (
    positionCourseId: string
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const { error } = await supabase
        .from('position_courses')
        .delete()
        .eq('id', positionCourseId)
      if (error) throw new Error(error.message)
      return { success: true }
    } catch (err) {
      const msg = describeSupabaseError(err, 'No se pudo quitar el curso')
      return { success: false, error: msg }
    }
  }

  // ── Crear puesto manualmente ──────────────────────────────────────────────

  const createPosition = async (
    name: string,
    departmentId: string,
    tipo: TipoDesempeno,
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const { error } = await supabase
        .from('positions')
        .insert([{ name: name.trim(), department_id: departmentId, tipo_desempeno: tipo }])
      if (error) throw new Error(error.message)
      invalidarCatalogoOrganizacional()
      return { success: true }
    } catch (err) {
      const msg = describeSupabaseError(err, 'No se pudo crear el puesto')
      return { success: false, error: msg }
    }
  }

  /**
   * Edita un puesto. Los empleados se ligan a su puesto por el nombre: al renombrarlo, Plantilla,
   * nuevos ingresos y su regla de promoción pasan al nombre nuevo para no perder sus cursos
   * requeridos. Las evaluaciones ya hechas conservan el puesto que tenían.
   */
  const updatePosition = async (
    position: Pick<Position, 'id' | 'name'>,
    name: string,
    departmentId: string,
    tipo: TipoDesempeno,
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const nuevo = name.trim().toLocaleUpperCase('es-MX')
      const { error } = await supabase.from('positions')
        .update({ name: nuevo, department_id: departmentId, tipo_desempeno: tipo }).eq('id', position.id)
      if (error) throw new Error(error.message)
      if (nuevo !== position.name) {
        for (const tabla of ['employees', 'nuevo_ingreso', 'reglas_promocion'] as const) {
          const { error: renameError } = await supabase.from(tabla).update({ puesto: nuevo }).eq('puesto', position.name)
          if (renameError) throw new Error(renameError.message)
        }
      }
      invalidarCatalogoOrganizacional()
      return { success: true }
    } catch (err) {
      return { success: false, error: describeSupabaseError(err, 'No se pudo editar el puesto') }
    }
  }

  /**
   * Borra un puesto con sus cursos requeridos. No se borra si algún empleado lo tiene (habría que
   * cambiarlo de puesto primero) ni si lo usa la DNC.
   */
  const deletePosition = async (
    position: Pick<Position, 'id' | 'name'>,
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const { count, error: countError } = await supabase
        .from('employees').select('id', { count: 'exact', head: true }).eq('puesto', position.name)
      if (countError) throw new Error(countError.message)
      if (count) {
        return { success: false, error: `${count === 1 ? 'Un empleado tiene' : `${count} empleados tienen`} este puesto. Cámbialos de puesto antes de borrarlo.` }
      }
      const { error } = await supabase.from('positions').delete().eq('id', position.id)
      if (error) {
        // La DNC no deja borrar un puesto que usa (ON DELETE RESTRICT).
        if (error.code === '23503') return { success: false, error: 'La DNC usa este puesto; quítalo de sus necesidades antes de borrarlo.' }
        throw new Error(error.message)
      }
      invalidarCatalogoOrganizacional()
      return { success: true }
    } catch (err) {
      return { success: false, error: describeSupabaseError(err, 'No se pudo borrar el puesto') }
    }
  }

  // ── Crear curso manualmente ───────────────────────────────────────────────

  const createCourse = async (
    name: string,
    tipo: string = 'INDUCCIÓN',
    durationHours: number | null = null
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const { error } = await supabase
        .from('courses')
        .insert([{ name: name.trim(), tipo, duration_hours: durationHours }])
      if (error) throw new Error(error.message)
      return { success: true }
    } catch (err) {
      const msg = describeSupabaseError(err, 'No se pudo crear el curso')
      return { success: false, error: msg }
    }
  }

  // ── Actualizar curso (nombre / tipo / duración) ──────────────────────────

  const updateCourse = async (
    courseId: string,
    data: { name?: string; tipo?: string | null; duration_hours?: number | null }
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const payload: { name?: string; tipo?: string | null; duration_hours?: number | null } = {}
      if (data.name !== undefined) payload.name = data.name.trim()
      if (data.tipo !== undefined) payload.tipo = data.tipo
      if (data.duration_hours !== undefined) payload.duration_hours = data.duration_hours
      const { error } = await supabase
        .from('courses')
        .update(payload)
        .eq('id', courseId)
      if (error) throw new Error(error.message)
      return { success: true }
    } catch (err) {
      const msg = describeSupabaseError(err, 'No se pudo actualizar el curso')
      return { success: false, error: msg }
    }
  }

  const deleteCourse = async (
    courseId: string
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const { error } = await supabase
        .from('courses')
        .delete()
        .eq('id', courseId)
      if (error) throw new Error(error.message)
      return { success: true }
    } catch (err) {
      const msg = describeSupabaseError(err, 'No se pudo eliminar el curso')
      return { success: false, error: msg }
    }
  }

  return {
    importing,
    importError,
    matchingHistorial,
    matchError,
    // Catálogo
    fetchDepartments,
    fetchPositions,
    fetchCourses,
    fetchPositionCourses,
    fetchAllPositionCourses,
    fetchAllEmployeeCourses,
    // Historial
    fetchCourseAliases,
    fetchEmployees,
    fetchEmployeeCourses,
    fetchEmployeeProgress,
    parseHistorial,
    importHistorial,
    clearHistorial,
    deleteEmployee,
    updateEmployee,
    createPosition,
    updatePosition,
    deletePosition,
    createCourse,
    updateCourse,
    deleteCourse,
    addCoursesToPosition,
    removeCourseFromPosition,
    migrateGrades,
  }
}
