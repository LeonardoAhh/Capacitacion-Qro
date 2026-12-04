"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useMemo, useState } from "react"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import { Check, ChevronsUpDown, Download, Search, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import type { Course, Employee, EmployeeCourse } from "@/lib/hooks"
import { normalizeCourseName } from "@/lib/hooks/useCapacitacion"
import { descargarExcelAuditoria, filasAuditoria } from "@/lib/capacitacion/reportes-oficiales"
import { notify } from "@/lib/notify"
import { cn } from "@/lib/utils"
import { selectTriggerClasses } from "@/components/ui/select"
import { Pista } from "@/components/ui/tooltip"

interface CapCourseAuditDialogProps {
  open: boolean
  onOpenChange: (val: boolean) => void
  courses: Course[]
  employees: Employee[]
  empCourses: EmployeeCourse[]
}


export function CapCourseAuditDialog({ open, onOpenChange, courses, employees, empCourses }: CapCourseAuditDialogProps) {
  const [selectedCourseId, setSelectedCourseId] = useState<string>("")
  const [coursePickerOpen, setCoursePickerOpen] = useState(false)
  const [courseSearch, setCourseSearch] = useState("")
  const [isExporting, setIsExporting] = useState(false)

  useAlCambiar(open, (abierto) => {
    if (!abierto) {
      setCoursePickerOpen(false)
      setCourseSearch("")
    }
  })

  const sortedCourses = useMemo(() => {
    return [...courses].sort((a, b) => a.name.localeCompare(b.name, "es-MX"))
  }, [courses])

  // Montar cientos de opciones a la vez hacía lento el click del selector.
  // El buscador muestra un máximo de 50 coincidencias por interacción.
  const visibleCourses = useMemo(() => {
    const query = normalizeCourseName(courseSearch)
    const matching = query
      ? sortedCourses.filter(course => normalizeCourseName(course.name).includes(query))
      : sortedCourses
    return matching.slice(0, 50)
  }, [courseSearch, sortedCourses])

  // Una sola fila por empleado: siempre el intento más reciente del curso (reportes-oficiales).
  const auditData = useMemo(() => {
    const course = courses.find(c => c.id === selectedCourseId)
    return course ? filasAuditoria(course, { employees, empCourses }) : []
  }, [selectedCourseId, courses, employees, empCourses])

  const selectedCourseName = useMemo(() => {
    return courses.find(c => c.id === selectedCourseId)?.name || ""
  }, [courses, selectedCourseId])

  const handleClose = () => {
    if (!isExporting) onOpenChange(false)
  }

  const handleExport = async () => {
    if (auditData.length === 0 || isExporting) return
    setIsExporting(true)

    try {
      await descargarExcelAuditoria(auditData, selectedCourseName)
      notify.success(`Auditoría descargada (${auditData.length.toLocaleString("es-MX")} registros)`)
      onOpenChange(false)
    } catch (e) {
      console.error("Error al exportar auditoría:", e)
      notify.error("No se pudo descargar la auditoría")
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <ResponsiveShell
      open={open}
      onClose={handleClose}
      size="sm"
      title="Auditoría de curso"
      description="Exporta en Excel el intento más reciente de cada empleado en el curso seleccionado."
    >
      <ModalHeader
        title="Auditoría de curso"
        onClose={handleClose}
      />

      <ModalBody className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="audit-course-picker">Curso</Label>
          <Popover
            modal
            open={coursePickerOpen}
            onOpenChange={nextOpen => {
              setCoursePickerOpen(nextOpen)
              if (!nextOpen) setCourseSearch("")
            }}
          >
            <PopoverTrigger asChild>
              <Button
                id="audit-course-picker"
                type="button"
                variant="outline"
                role="combobox"
                aria-expanded={coursePickerOpen}
                aria-controls="audit-course-listbox"
                disabled={isExporting}
                className={selectTriggerClasses()}
              >
                <span className={cn("min-w-0 truncate text-left", !selectedCourseName && "text-muted-foreground")}>
                  {selectedCourseName || "Selecciona un curso…"}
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
                  value={courseSearch}
                  onChange={event => setCourseSearch(event.target.value)}
                  aria-label="Buscar curso"
                  placeholder="Buscar curso…"
                  className="h-(--control-height-sm) pl-9"
                />
              </div>
              <div id="audit-course-listbox" role="listbox" className="max-h-60 overflow-y-auto overscroll-contain p-1">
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
                        onClick={() => {
                          setSelectedCourseId(course.id)
                          setCoursePickerOpen(false)
                          setCourseSearch("")
                        }}
                        className="flex min-h-(--menu-item-height) w-full min-w-0 items-center gap-2 rounded-sm px-2.5 text-left text-body-md outline-none transition-colors hover:bg-accent focus-visible:bg-accent"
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

        {selectedCourseId && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/30 px-4 py-3">
            <span className="flex min-w-0 items-center gap-2 text-label-sm text-foreground">
              <Users className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="truncate">{selectedCourseName}</span>
            </span>
            <span className="shrink-0 text-body-sm tabular-nums text-muted-foreground">
              {auditData.length === 0
                ? "Sin registros"
                : `${auditData.length.toLocaleString("es-MX")} registro${auditData.length !== 1 ? "s" : ""}`}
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
        confirmDisabled={auditData.length === 0}
      />
    </ResponsiveShell>
  )
}
