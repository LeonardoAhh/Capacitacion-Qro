"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useEffect, useId, useMemo, useRef, useState } from "react"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import { Check, ChevronsUpDown, Download, Search, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { isoATexto } from "@/lib/fechas"
import type { Course, Employee, EmployeeCourse } from "@/lib/hooks"
import { normalizeCourseName } from "@/lib/hooks/useCapacitacion"
import { descargarExcelIt, fechasDelCurso, filasIt, registrosDelCurso } from "@/lib/capacitacion/reportes-oficiales"
import { notify } from "@/lib/notify"
import { cn } from "@/lib/utils"
import { selectTriggerClasses } from "@/components/ui/select"
import { Pista } from "@/components/ui/tooltip"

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
  const [pickerOpen, setPickerOpen] = useState(false)
  const [courseSearch, setCourseSearch] = useState("")
  const [isExporting, setIsExporting] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const listId = useId()
  const codeFieldId = useId()
  const dateFieldId = useId()

  useAlCambiar(open, (abierto) => {
    if (!abierto) {
      setPickerOpen(false)
      setCourseSearch("")
    }
  })

  useEffect(() => {
    if (!pickerOpen) return
    const frame = requestAnimationFrame(() => searchRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [pickerOpen])

  const sortedCourses = useMemo(
    () => [...courses].sort((a, b) => a.name.localeCompare(b.name, "es-MX")),
    [courses],
  )

  const visibleCourses = useMemo(() => {
    const query = normalizeCourseName(courseSearch)
    const matching = query
      ? sortedCourses.filter(course => normalizeCourseName(course.name).includes(query))
      : sortedCourses
    return matching.slice(0, 50)
  }, [courseSearch, sortedCourses])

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
    setPickerOpen(false)
    setCourseSearch("")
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
          <Popover
            modal
            open={pickerOpen}
            onOpenChange={nextOpen => {
              setPickerOpen(nextOpen)
              if (!nextOpen) setCourseSearch("")
            }}
          >
            <PopoverTrigger asChild>
              <Button
                id="it-course-picker"
                type="button"
                variant="outline"
                role="combobox"
                aria-expanded={pickerOpen}
                aria-controls={listId}
                disabled={isExporting}
                className={selectTriggerClasses()}
              >
                <span className={cn("min-w-0 truncate text-left", !selectedCourse && "text-muted-foreground")}>
                  {selectedCourse?.name || "Selecciona un curso…"}
                </span>
                <ChevronsUpDown className="ml-2 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              side="bottom"
              className="w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] overflow-hidden p-0"
            >
              <div className="relative border-b border-border/60 p-2">
                <Search className="pointer-events-none absolute left-5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  ref={searchRef}
                  value={courseSearch}
                  onChange={event => setCourseSearch(event.target.value)}
                  onKeyDown={event => {
                    if (event.key === "Enter" && visibleCourses.length > 0) {
                      event.preventDefault()
                      pickCourse(visibleCourses[0].id)
                    }
                  }}
                  aria-label="Buscar curso"
                  placeholder="Buscar curso…"
                  className="h-(--control-height-sm) pl-9"
                />
              </div>
              <div id={listId} role="listbox" className="max-h-60 overflow-y-auto overscroll-contain p-1">
                {visibleCourses.length === 0 ? (
                  <p className="px-3 py-6 text-center text-body-sm text-muted-foreground">No se encontraron cursos.</p>
                ) : (
                  visibleCourses.map(course => {
                    const isSelected = selectedCourseId === course.id
                    return (
                      <Pista texto={nombrePropio(course.name)} key={course.id}><button
                       
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => pickCourse(course.id)}
                        className="flex min-h-(--menu-item-height) w-full min-w-0 cursor-pointer items-center gap-2 rounded-sm px-2.5 text-left text-body-md transition-colors hover:bg-accent focus-visible:bg-accent"
                      >
                        <Check
                          className={cn("size-4 shrink-0 text-primary-text", isSelected ? "opacity-100" : "opacity-0")}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1 truncate">{nombrePropio(course.name)}</span>
                      </button></Pista>
                    )
                  })
                )}
                {sortedCourses.length > visibleCourses.length && !courseSearch && (
                  <p className="px-3 py-2 text-center text-body-sm text-muted-foreground">
                    Escribe para buscar en los {sortedCourses.length.toLocaleString("es-MX")} cursos.
                  </p>
                )}
              </div>
            </PopoverContent>
          </Popover>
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
