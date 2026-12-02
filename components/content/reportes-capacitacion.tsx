"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { ModalBody, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { Spinner } from "@/components/ui/spinner"
import { CapCourseAuditDialog } from "@/components/content/cap-course-audit-dialog"
import { CapCourseItDialog } from "@/components/content/cap-course-it-dialog"
import { CapReportPreviewDialog } from "@/components/content/cap-report-preview-dialog"
import { useCapacitacion } from "@/lib/hooks"
import type { Course, Employee, EmployeeCourse, Position, PositionCourse } from "@/lib/hooks"
import { EMPLEADO_CREADO_EVENT } from "@/lib/hooks/useNuevoIngreso"
import { PUESTO_CURSOS_EVENT } from "@/lib/hooks/useCapacitacion"
import { downloadExcelReport } from "@/lib/capacitacion/excel"
import { notify } from "@/lib/notify"
import { describeSupabaseError } from "@/lib/supabase/errors"

export type ReporteCapacitacion = "auditoria" | "reporte" | "formato-it"

interface Datos {
  courses: Course[]
  positions: Position[]
  positionCourses: PositionCourse[]
  employees: Employee[]
  empCourses: EmployeeCourse[]
}

/** Los datos se reutilizan unos minutos: sacar varios reportes seguidos no los vuelve a descargar. */
const VIGENCIA_MS = 5 * 60 * 1000
let cache: { datos: Datos; leidos: number } | null = null
const cacheVigente = () => cache && Date.now() - cache.leidos < VIGENCIA_MS ? cache.datos : null

// Un alta de empleado o una asignación de cursos cambian los reportes: se vuelven a leer.
if (typeof window !== "undefined") {
  const olvidar = () => { cache = null }
  window.addEventListener(EMPLEADO_CREADO_EVENT, olvidar)
  window.addEventListener(PUESTO_CURSOS_EVENT, olvidar)
}

/**
 * Auditoría de curso, Reporte general y Formato IT desde las acciones rápidas, en cualquier página.
 * Plantilla, cursos y calificaciones se descargan solo al pedir un reporte; mientras llegan, un
 * modal corto dice que se están preparando.
 */
export function ReportesCapacitacion({ reporte, onClose }: { reporte: ReporteCapacitacion | null; onClose: () => void }) {
  const capacitacion = useCapacitacion()
  // Las funciones del hook se recrean en cada render: se leen del ref.
  const capacitacionRef = useRef(capacitacion)
  useLayoutEffect(() => { capacitacionRef.current = capacitacion })
  // Los datos con que se abrió el reporte: no cambian mientras está abierto aunque la caché venza.
  const [cargados, setCargados] = useState<Datos | null>(null)
  const [abiertoCon, setAbiertoCon] = useState(reporte)
  if (reporte !== abiertoCon) {
    setAbiertoCon(reporte)
    setCargados(reporte ? cacheVigente() : null)
  }
  const datos = cargados ?? (reporte ? cacheVigente() : null)

  useEffect(() => {
    if (!reporte || cacheVigente()) return
    let active = true
    const { fetchCourses, fetchPositions, fetchAllPositionCourses, fetchEmployees, fetchAllEmployeeCourses } = capacitacionRef.current
    void (async () => {
      try {
        const courses = await fetchCourses()
        const [positions, positionCourses, employees, empCourses] = await Promise.all([
          fetchPositions(), fetchAllPositionCourses(courses), fetchEmployees(), fetchAllEmployeeCourses(courses),
        ])
        const leidos = { courses, positions, positionCourses, employees, empCourses }
        cache = { datos: leidos, leidos: Date.now() }
        if (active) setCargados(leidos)
      } catch (cause) {
        if (!active) return
        notify.error(describeSupabaseError(cause, "No se pudieron preparar los datos del reporte"))
        onClose()
      }
    })()
    return () => { active = false }
  }, [reporte, onClose])

  if (!reporte) return null

  if (!datos) {
    return (
      <ResponsiveShell open onClose={onClose} size="xs" title="Preparando reporte">
        <ModalHeader title="Preparando reporte" onClose={onClose} />
        <ModalBody>
          <p role="status" className="flex items-center gap-2 text-body-md text-muted-foreground">
            <Spinner />Cargando plantilla y cursos…
          </p>
        </ModalBody>
      </ResponsiveShell>
    )
  }

  const cambiar = (abierto: boolean) => { if (!abierto) onClose() }

  return (
    <>
      <CapCourseAuditDialog open={reporte === "auditoria"} onOpenChange={cambiar}
        courses={datos.courses} employees={datos.employees} empCourses={datos.empCourses} />
      <CapReportPreviewDialog open={reporte === "reporte"} onClose={onClose}
        onDownload={() => downloadExcelReport(datos)}
        employeeCount={datos.employees.length} courseCount={datos.courses.length} />
      <CapCourseItDialog open={reporte === "formato-it"} onOpenChange={cambiar}
        courses={datos.courses} employees={datos.employees} empCourses={datos.empCourses} />
    </>
  )
}
