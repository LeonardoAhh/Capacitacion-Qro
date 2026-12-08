"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useId, useMemo, useState } from "react"
import { Download, Users } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Combobox } from "@/components/ui/combobox"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { isoATexto } from "@/lib/fechas"
import type { Course, Employee, EmployeeCourse } from "@/lib/hooks"
import { descargarExcelIt, fechasDelCurso, filasIt, registrosDelCurso } from "@/lib/capacitacion/reportes-oficiales"
import { notify } from "@/lib/notify"

const CODIGOS_STORAGE_KEY = "cap:it-codigos-curso"

interface CapCourseItDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  courses: Course[]
  employees: Employee[]
  empCourses: EmployeeCourse[]
}

function leerCodigosGuardados(): Record<string, string> {
  if (typeof window === "undefined") return {}
  try {
    const raw = window.localStorage.getItem(CODIGOS_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, string>)
      : {}
  } catch {
    return {}
  }
}

function guardarCodigoCurso(courseId: string, codigo: string) {
  try {
    const actuales = leerCodigosGuardados()
    actuales[courseId] = codigo
    window.localStorage.setItem(CODIGOS_STORAGE_KEY, JSON.stringify(actuales))
  } catch {
    // Almacenamiento no disponible en contextos restringidos.
  }
}

/**
 * Exporta los registros de un curso y una fecha de aplicación específicos en el formato
 * requerido por la plataforma de IT (hoja "hoja1"):
 * NoEmpleado, CodCurso, FechaAplicacion, Calificacion y Observaciones.
 */
export function CapCourseItDialog({ open, onOpenChange, courses, employees, empCourses }: CapCourseItDialogProps) {
  const [selectedCourseId, setSelectedCourseId] = useState("")
  const [codCurso, setCodCurso] = useState("")
  const [selectedDate, setSelectedDate] = useState("")
  const [isExporting, setIsExporting] = useState(false)
  const codeFieldId = useId()
  const dateFieldId = useId()

  const courseOptions = useMemo(
    () => [...courses]
      .sort((a, b) => a.name.localeCompare(b.name, "es-MX"))
      .map(course => ({ value: course.id, label: nombrePropio(course.name) })),
    [courses],
  )

  const selectedCourse = useMemo(() => courses.find(c => c.id === selectedCourseId) ?? null, [courses, selectedCourseId])

  // Registros, fechas y filas salen de reportes-oficiales (los mismos que usa el asistente).
  const courseRecords = useMemo(
    () => selectedCourse ? registrosDelCurso(selectedCourse, empCourses) : [],
    [selectedCourse, empCourses],
  )

  const availableDates = useMemo(
    () => fechasDelCurso(courseRecords, employees).map(item => ({ ...item, label: isoATexto(item.iso) })),
    [courseRecords, employees],
  )

  // Si cambia el curso o la fecha elegida ya no existe en él, selecciona la más reciente.
  const activeDate = useMemo(() => {
    if (availableDates.some(item => item.iso === selectedDate)) return selectedDate
    return availableDates[0]?.iso ?? ""
  }, [availableDates, selectedDate])

  const exportRows = useMemo(
    () => selectedCourse && activeDate ? filasIt(courseRecords, employees, activeDate) : [],
    [selectedCourse, activeDate, courseRecords, employees],
  )

  const trimmedCode = codCurso.trim()

  const handleClose = () => {
    if (!isExporting) onOpenChange(false)
  }

  const pickCourse = (courseId: string) => {
    setSelectedCourseId(courseId)
    setCodCurso(leerCodigosGuardados()[courseId] ?? "")
    setSelectedDate("")
  }

  const handleExport = async () => {
    if (!selectedCourse || !activeDate || !trimmedCode || exportRows.length === 0 || isExporting) return
    setIsExporting(true)

    try {
      guardarCodigoCurso(selectedCourse.id, trimmedCode)
      await descargarExcelIt(exportRows, trimmedCode, selectedCourse.name)
      notify.success(`Excel descargado (${exportRows.length.toLocaleString("es-MX")} registros)`)
      onOpenChange(false)
    } catch (caught) {
      console.error("Error al exportar formato IT:", caught)
      notify.error("No se pudo descargar el Excel")
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <ResponsiveShell
      open={open}
      onClose={handleClose}
      size="sm"
      title="Exportar formato IT"
      description="Descarga en Excel los registros del curso y fecha seleccionados con el formato para la plataforma de IT."
    >
      <ModalHeader title="Exportar formato IT" onClose={handleClose} />

      <ModalBody className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="it-course-picker">Curso</Label>
          <Combobox
            id="it-course-picker"
            modal
            options={courseOptions}
            value={selectedCourseId || null}
            onSelect={pickCourse}
            disabled={isExporting}
            placeholder="Selecciona un curso…"
            searchLabel="Buscar curso"
            searchPlaceholder="Buscar curso…"
            emptyLabel="No se encontraron cursos."
          />
        </div>

        {selectedCourse && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor={codeFieldId}>CodCurso</Label>
              <Input
                id={codeFieldId}
                autoComplete="off"
                disabled={isExporting}
                placeholder="Ej. 104"
                value={codCurso}
                onChange={event => setCodCurso(event.target.value)}
                className="tabular-nums"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor={dateFieldId}>Fecha de aplicación</Label>
              <Select
                value={activeDate}
                onValueChange={setSelectedDate}
                disabled={isExporting || availableDates.length === 0}
              >
                <SelectTrigger id={dateFieldId} className="w-full tabular-nums">
                  <SelectValue placeholder="Sin fechas registradas" />
                </SelectTrigger>
                <SelectContent matchTriggerWidth className="max-h-60">
                  {availableDates.map(item => (
                    <SelectItem key={item.iso} value={item.iso}>
                      {item.label} ({item.count})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}

        {selectedCourse && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-4 py-3">
            <span className="flex min-w-0 items-center gap-2 text-label-sm text-foreground">
              <Users className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="truncate">{nombrePropio(selectedCourse.name)}</span>
            </span>
            <span className="shrink-0 text-body-sm tabular-nums text-muted-foreground">
              {exportRows.length === 0
                ? "Sin registros"
                : `${exportRows.length.toLocaleString("es-MX")} ${exportRows.length === 1 ? "registro" : "registros"}`}
            </span>
          </div>
        )}
      </ModalBody>

      <ModalFooter
        onCancel={handleClose}
        cancelLabel="Cancelar"
        onConfirm={handleExport}
        saving={isExporting}
        confirmLabel="Descargar Excel"
        confirmIcon={<Download className="size-4" aria-hidden="true" />}
        confirmDisabled={!trimmedCode || exportRows.length === 0}
      />
    </ResponsiveShell>
  )
}
