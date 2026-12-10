import type { Course, Employee, EmployeeCourse } from "@/lib/hooks"
import { getLatestEmployeeCourseAttempts, normalizeCourseName } from "@/lib/hooks/useCapacitacion"
import { isPassingCourseGrade } from "@/lib/capacitacion/utils"

/**
 * Auditoría de curso y Formato IT: qué filas llevan y cómo se escribe su Excel. Lo usan sus ventanas
 * (acciones rápidas) y el asistente, así el archivo es idéntico venga de donde venga.
 */

type Datos = { employees: Employee[]; empCourses: EmployeeCourse[] }

const esDelCurso = (curso: Course) => {
  const norma = normalizeCourseName(curso.name)
  return (registro: EmployeeCourse) => {
    if (registro.course_id === curso.id) return true
    const nombre = normalizeCourseName(registro.course?.name ?? registro.raw_course_name ?? "")
    return Boolean(nombre) && nombre === norma
  }
}

// ─── Auditoría ───────────────────────────────────────────────────

export interface FilaAuditoria {
  empleadoId: string
  nombre: string
  puesto: string
  numero: string
  calificacion: number | null
  fecha: string | null
  estado: "pendiente" | "aprobado" | "reprobado"
}

const estadoCurso = (calificacion: number | null): FilaAuditoria["estado"] =>
  calificacion == null ? "pendiente" : isPassingCourseGrade(calificacion) ? "aprobado" : "reprobado"

/** Una fila por empleado con el intento más reciente del curso, por nombre. */
export function filasAuditoria(curso: Course, { employees, empCourses }: Datos): FilaAuditoria[] {
  const porId = new Map(employees.map(empleado => [empleado.id, empleado]))
  return getLatestEmployeeCourseAttempts(empCourses)
    .filter(esDelCurso(curso))
    .map(registro => {
      const empleado = porId.get(registro.employee_id)
      const calificacion = registro.calificacion ?? null
      return {
        empleadoId: registro.employee_id,
        nombre: empleado?.nombre || "Empleado desconocido",
        puesto: empleado?.puesto || "-",
        numero: empleado?.numero || "-",
        calificacion,
        fecha: registro.fecha_aplicacion ?? null,
        estado: estadoCurso(calificacion),
      }
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es-MX"))
}

export async function descargarExcelAuditoria(filas: readonly FilaAuditoria[], nombreCurso: string): Promise<void> {
  const ExcelJS = await import("exceljs")
  // @ts-expect-error file-saver no incluye declaraciones de tipos en este proyecto
  const { saveAs } = await import("file-saver")
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet("Auditoría")
  sheet.columns = [
    { header: "Número empleado", key: "numero", width: 18 },
    { header: "Nombre", key: "nombre", width: 35 },
    { header: "Puesto", key: "puesto", width: 30 },
    { header: "Curso Evaluado", key: "curso", width: 40 },
    { header: "Fecha Aplicación", key: "fecha", width: 18 },
    { header: "Calificación", key: "calif", width: 15 },
    { header: "Estado", key: "estado", width: 15 },
  ]
  for (const fila of filas) {
    sheet.addRow({
      numero: fila.numero,
      nombre: fila.nombre,
      puesto: fila.puesto,
      curso: nombreCurso,
      fecha: fila.fecha ? fila.fecha.split("-").reverse().join("/") : "-",
      calif: fila.calificacion != null ? String(fila.calificacion) : "-",
      estado: fila.estado.toUpperCase(),
    })
  }
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" }, name: "Arial", size: 11 }
  sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF18181B" } }
  sheet.getRow(1).alignment = { vertical: "middle", horizontal: "center" }

  const buffer = await workbook.xlsx.writeBuffer()
  const hoy = new Date().toISOString().slice(0, 10)
  const slug = normalizeCourseName(nombreCurso).toLowerCase().replace(/\s+/g, "-") || "curso"
  saveAs(new Blob([buffer]), `auditoria-${slug}-${hoy}.xlsx`)
}

// ─── Formato IT ──────────────────────────────────────────────────

export interface FilaIt { numero: string; fecha: string; calificacion: number | null }

export function fechaIso(valor: string | null | undefined): string | null {
  if (!valor) return null
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(valor.trim())
  return match ? match[1] : null
}

const compararNumero = (a: string, b: string) => {
  const na = Number(a)
  const nb = Number(b)
  if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb
  return a.localeCompare(b, "es-MX", { numeric: true })
}

/** Registros del curso (todos los intentos), para elegir fecha y armar el formato. */
export function registrosDelCurso(curso: Course, empCourses: readonly EmployeeCourse[]): EmployeeCourse[] {
  return empCourses.filter(esDelCurso(curso))
}

/** Fechas en que se aplicó el curso (la más reciente primero) con cuántos empleados con número. */
export function fechasDelCurso(registros: readonly EmployeeCourse[], employees: readonly Employee[]): { iso: string; count: number }[] {
  const porId = new Map(employees.map(empleado => [empleado.id, empleado]))
  const porFecha = new Map<string, Set<string>>()
  for (const registro of registros) {
    const iso = fechaIso(registro.fecha_aplicacion)
    const numero = porId.get(registro.employee_id)?.numero?.trim()
    if (!iso || !numero) continue
    porFecha.set(iso, (porFecha.get(iso) ?? new Set()).add(numero))
  }
  return [...porFecha].map(([iso, numeros]) => ({ iso, count: numeros.size })).sort((a, b) => b.iso.localeCompare(a.iso))
}

/** Una fila por número de empleado con su calificación en esa fecha. */
export function filasIt(registros: readonly EmployeeCourse[], employees: readonly Employee[], fecha: string): FilaIt[] {
  const porId = new Map(employees.map(empleado => [empleado.id, empleado]))
  const porNumero = new Map<string, FilaIt>()
  for (const registro of registros) {
    const iso = fechaIso(registro.fecha_aplicacion)
    if (iso !== fecha) continue
    const numero = porId.get(registro.employee_id)?.numero?.trim()
    if (!numero) continue
    porNumero.set(numero, { numero, fecha: iso, calificacion: registro.calificacion ?? null })
  }
  return [...porNumero.values()].sort((a, b) => compararNumero(a.numero, b.numero))
}

const nombreArchivo = (nombre: string) =>
  nombre.replace(/[<>:"/\\|?*\u0000-\u001F]/g, "").replace(/\s+/g, " ").trim() || "curso"

/** Hoja "hoja1" que pide la plataforma de IT: NoEmpleado, CodCurso, FechaAplicacion, Calificacion, Observaciones. */
export async function descargarExcelIt(filas: readonly FilaIt[], codigo: string, nombreCurso: string): Promise<void> {
  const ExcelJS = await import("exceljs")
  // @ts-expect-error file-saver no incluye declaraciones de tipos en este proyecto
  const { saveAs } = await import("file-saver")
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet("hoja1")
  sheet.columns = [
    { header: "NoEmpleado", key: "noEmpleado", width: 15 },
    { header: "CodCurso", key: "codCurso", width: 16 },
    { header: "FechaAplicacion", key: "fechaAplicacion", width: 18 },
    { header: "Calificacion", key: "calificacion", width: 14 },
    { header: "Observaciones", key: "observaciones", width: 24 },
  ]
  const codigoFinal = /^\d+$/.test(codigo) ? Number(codigo) : codigo
  for (const fila of filas) {
    const [y, m, d] = fila.fecha.split("-").map(Number)
    const agregada = sheet.addRow({
      noEmpleado: /^\d+$/.test(fila.numero) ? Number(fila.numero) : fila.numero,
      codCurso: codigoFinal,
      fechaAplicacion: new Date(Date.UTC(y, m - 1, d)),
      calificacion: fila.calificacion ?? "",
      observaciones: "",
    })
    agregada.getCell("fechaAplicacion").numFmt = "dd/mm/yyyy"
  }
  const encabezado = sheet.getRow(1)
  encabezado.font = { bold: true, color: { argb: "FF000000" }, name: "Arial", size: 11 }
  encabezado.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF92D050" } }
  encabezado.alignment = { vertical: "middle", horizontal: "center" }

  const buffer = await workbook.xlsx.writeBuffer()
  saveAs(new Blob([buffer]), `${nombreArchivo(nombreCurso)}.xlsx`)
}
