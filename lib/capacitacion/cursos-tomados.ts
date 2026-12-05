import { fetchAllRows } from "@/lib/supabase/fetchAll"

/**
 * Todos los cursos tomados (employee_courses), una sola descarga para los paneles de Inicio que los
 * usan (Cumplimiento, Por año de ingreso, Cursos impartidos y Horas): cada uno filtra en memoria.
 * Columnas: las que pide cualquiera de ellos. Se reutiliza unos minutos y, si dos la piden a la
 * vez, comparten la misma consulta.
 */
export interface CursoTomado {
  employee_id: string | null
  numero_empleado: string | null
  course_id: string | null
  raw_course_name: string | null
  fecha_aplicacion: string | null
  calificacion: number | null
  departamento_empleado: string | null
}

const COLUMNAS = "employee_id, numero_empleado, course_id, raw_course_name, fecha_aplicacion, calificacion, departamento_empleado"
const VIGENCIA_MS = 5 * 60_000

let guardado: { filas: CursoTomado[]; leidos: number } | null = null
let enCurso: Promise<CursoTomado[]> | null = null

/** `forzar` (Reintentar) ignora lo guardado y vuelve a leer. */
export function cargarCursosTomados(forzar = false): Promise<CursoTomado[]> {
  if (!forzar && guardado && Date.now() - guardado.leidos < VIGENCIA_MS) return Promise.resolve(guardado.filas)
  if (!forzar && enCurso) return enCurso
  enCurso = fetchAllRows<CursoTomado>("employee_courses", COLUMNAS)
    .then(filas => {
      guardado = { filas, leidos: Date.now() }
      return filas
    })
    .finally(() => { enCurso = null })
  return enCurso
}
