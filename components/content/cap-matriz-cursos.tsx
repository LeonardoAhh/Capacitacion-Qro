"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { BadgeCheck, BookOpen, Clock3, OctagonX, TriangleAlert, type LucideIcon } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { isPassingCourseGrade } from "@/lib/capacitacion/utils"
import type { EmployeeCourse, EmployeeProgress } from "@/lib/hooks"
import { cn } from "@/lib/utils"

type Estado = "aprobado" | "reprobado" | "pendiente" | "registrado"

const ESTADO: Record<Estado, { icon: LucideIcon; color: string; label: string }> = {
  aprobado: { icon: BadgeCheck, color: "text-success", label: "Aprobado" },
  reprobado: { icon: OctagonX, color: "text-destructive", label: "Reprobado" },
  pendiente: { icon: Clock3, color: "text-muted-foreground", label: "Pendiente" },
  registrado: { icon: BookOpen, color: "text-muted-foreground", label: "Sin calificación" },
}

/** Convierte YYYY-MM-DD a DD/MM/YYYY. */
function formatDate(value: string) {
  return value.split("-").reverse().join("/")
}

function CursoRow({ nombre, fecha, calificacion, estado }: {
  nombre: string
  fecha: string | null
  calificacion: number | null
  estado: Estado
}) {
  const { icon: Icon, color, label } = ESTADO[estado]
  return (
    <TableRow>
      <TableCell className="text-label-sm text-foreground">
        <div className="flex min-w-0 items-center gap-3">
          <Icon className={cn("size-4 shrink-0", color)} aria-hidden="true" />
          <p className="min-w-0 break-words">
            <span className="sr-only">{label}: </span>{nombrePropio(nombre)}
          </p>
        </div>
      </TableCell>
      <TableCell className="w-28 px-2 text-right text-body-sm tabular-nums text-muted-foreground">
        {fecha ? formatDate(fecha) : null}
      </TableCell>
      <TableCell className="w-16 px-2 text-right">
        {calificacion != null && (
          <Badge variant={estado === "aprobado" ? "success" : "destructive"} size="sm" className="min-w-8 justify-center tabular-nums"
            aria-label={`Calificación ${calificacion}`}>
            {calificacion}
          </Badge>
        )}
      </TableCell>
    </TableRow>
  )
}

const EMPTY = "rounded-xl border border-dashed border-border px-(--card-padding) py-8 text-center text-body-sm text-muted-foreground"

/** Cursos que pide el puesto, en el orden del catálogo, con su estado actual. */
export function CursosRequeridos({ progress, flat = false }: { progress: EmployeeProgress; flat?: boolean }) {
  if (!progress.positionFound) {
    return (
      <Alert variant="warning" role="status">
        <TriangleAlert aria-hidden="true" className="size-4" />
        <AlertDescription>El puesto no está en el catálogo. Agrégalo en el apartado Puestos de Plantilla.</AlertDescription>
      </Alert>
    )
  }
  if (!progress.courses.length) return <p className={EMPTY}>Este puesto no tiene cursos requeridos.</p>
  const table = (
    <Table className="table-fixed">
      <caption className="sr-only">Cursos requeridos</caption>
      <colgroup>
        <col />
        <col className="w-28" />
        <col className="w-16" />
      </colgroup>
      <TableHeader className="sr-only">
        <TableRow>
          <TableHead scope="col">Curso</TableHead>
          <TableHead scope="col">Fecha</TableHead>
          <TableHead scope="col">Calificación</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {progress.courses.map(course => (
          <CursoRow key={course.courseId} nombre={course.courseName} fecha={course.fechaAplicacion}
            calificacion={course.calificacion} estado={course.status} />
        ))}
      </TableBody>
    </Table>
  )
  return flat
    ? <div className="overflow-hidden rounded-xl border border-border bg-card">{table}</div>
    : <Card className="overflow-hidden">{table}</Card>
}

/** Último intento de cada curso registrado, incluidos los que no pide el puesto. */
export function HistorialCursos({ courses, flat = false }: { courses: EmployeeCourse[]; flat?: boolean }) {
  if (!courses.length) return <p className={EMPTY}>No hay cursos registrados.</p>
  const table = (
    <Table className="table-fixed">
      <caption className="sr-only">Historial de cursos</caption>
      <colgroup>
        <col />
        <col className="w-28" />
        <col className="w-16" />
      </colgroup>
      <TableHeader className="sr-only">
        <TableRow>
          <TableHead scope="col">Curso</TableHead>
          <TableHead scope="col">Fecha</TableHead>
          <TableHead scope="col">Calificación</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {courses.map(course => {
          const grade = course.calificacion
          const estado: Estado = grade == null ? "registrado" : isPassingCourseGrade(grade) ? "aprobado" : "reprobado"
          return (
            <CursoRow key={course.id} nombre={course.course?.name ?? course.raw_course_name}
              fecha={course.fecha_aplicacion} calificacion={grade} estado={estado} />
          )
        })}
      </TableBody>
    </Table>
  )
  return flat
    ? <div className="overflow-hidden rounded-xl border border-border bg-card">{table}</div>
    : <Card className="overflow-hidden">{table}</Card>
}
