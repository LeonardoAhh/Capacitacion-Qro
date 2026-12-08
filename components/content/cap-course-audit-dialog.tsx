"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useMemo, useState } from "react"
import { Download, Users } from "lucide-react"
import { Label } from "@/components/ui/label"
import { Combobox } from "@/components/ui/combobox"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import type { Course, Employee, EmployeeCourse } from "@/lib/hooks"
import { descargarExcelAuditoria, filasAuditoria } from "@/lib/capacitacion/reportes-oficiales"
import { notify } from "@/lib/notify"

interface CapCourseAuditDialogProps {
  open: boolean
  onOpenChange: (val: boolean) => void
  courses: Course[]
  employees: Employee[]
  empCourses: EmployeeCourse[]
}


export function CapCourseAuditDialog({ open, onOpenChange, courses, employees, empCourses }: CapCourseAuditDialogProps) {
  const [selectedCourseId, setSelectedCourseId] = useState<string>("")
  const [isExporting, setIsExporting] = useState(false)

  const courseOptions = useMemo(
    () => [...courses]
      .sort((a, b) => a.name.localeCompare(b.name, "es-MX"))
      .map(course => ({ value: course.id, label: nombrePropio(course.name) })),
    [courses],
  )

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
          <Combobox
            id="audit-course-picker"
            modal
            options={courseOptions}
            value={selectedCourseId || null}
            onSelect={setSelectedCourseId}
            disabled={isExporting}
            placeholder="Selecciona un curso…"
            searchLabel="Buscar curso"
            searchPlaceholder="Buscar curso…"
            emptyLabel="No se encontraron cursos."
          />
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
