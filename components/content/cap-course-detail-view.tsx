"use client"
import { EmptyState } from "@/components/ui/empty-state"

import { TablePagination } from "@/components/ui/table-pagination"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useMemo, useState, type ReactNode } from "react"
import { Card } from "@/components/ui/card"
import { Badge, type BadgeProps } from "@/components/ui/badge"
import { Pista } from "@/components/ui/tooltip"
import { useHeaderTrail } from "@/components/ui/header-trail"
import { HeaderSearch } from "@/components/ui/header-search"
import { SearchInput } from "@/components/ui/search-input"
import { SummaryStrip } from "@/components/ui/summary-strip"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableSortButton, tableAriaSort, type TableSortDirection, TableLoadingRows } from "@/components/ui/table"
import { empleadosAsignadosAlCurso } from "@/lib/capacitacion/course-metrics"
import { formatDate } from "@/lib/hooks/useNuevoIngreso"
import type { Course, Position, PositionCourse, Employee, EmployeeCourse } from "@/lib/hooks"
import { useFilasQueCaben } from "@/lib/hooks/useFilasQueCaben"

const PAGE_SIZE = 10

type Estado = ReturnType<typeof empleadosAsignadosAlCurso>[number]["estado"]

/** Etiqueta, insignia y color del resumen de cada estado, en el orden del resumen. */
const ESTADOS: { estado: Estado; label: string; plural: string; variant: NonNullable<BadgeProps["variant"]>; tone: string }[] = [
  { estado: "aprobado", label: "Aprobado", plural: "Aprobados", variant: "success", tone: "text-success" },
  { estado: "reprobado", label: "Reprobado", plural: "Reprobados", variant: "destructive", tone: "text-destructive" },
  { estado: "pendiente", label: "Pendiente", plural: "Pendientes", variant: "warning", tone: "text-warning-deep" },
]
/** Del más urgente al resuelto: pendiente, reprobado, aprobado. */
const PRIORIDAD_PENDIENTE: Record<Estado, number> = { pendiente: 0, reprobado: 1, aprobado: 2 }
const ESTADO_META = Object.fromEntries(ESTADOS.map(meta => [meta.estado, meta])) as Record<Estado, (typeof ESTADOS)[number]>

interface CapCourseDetailViewProps {
  course: Course
  employees: Employee[]
  positions: Position[]
  positionCourses: PositionCourse[]
  empCourses: EmployeeCourse[]
  loadingDetails?: boolean
  onBack: () => void
  isReadOnly?: boolean
  /**
   * Junto a la lista de Cursos: la lupa del header sigue buscando cursos, así que la búsqueda de
   * empleados va aquí y el curso no se suma a la ruta (la fila resaltada dice cuál es).
   */
  junto?: boolean
  /** Acción principal a la derecha de la búsqueda cuando va junto a la lista (p. ej. Nuevo curso). */
  action?: ReactNode
}

export function CapCourseDetailView({
  course, employees, positions, positionCourses, empCourses, loadingDetails = false, onBack, junto = false, action,
}: CapCourseDetailViewProps) {
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  // Orden por estado: "asc" pone primero los pendientes, "desc" los aprobados; null, el de siempre.
  const [ordenEstado, setOrdenEstado] = useState<TableSortDirection>(null)

  const asignados = useMemo(
    () => empleadosAsignadosAlCurso(course.id, employees, positions, positionCourses, empCourses),
    [course.id, employees, positions, positionCourses, empCourses],
  )

  const term = search.toLowerCase()
  const filtered = asignados.filter(row => row.nombre.toLowerCase().includes(term) || (row.puesto ?? "").toLowerCase().includes(term))
  const ordenados = ordenEstado
    ? [...filtered].sort((a, b) => (PRIORIDAD_PENDIENTE[a.estado] - PRIORIDAD_PENDIENTE[b.estado]) * (ordenEstado === "asc" ? 1 : -1))
    : filtered
  const [tablaRef, pageSize] = useFilasQueCaben(PAGE_SIZE)
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const paginated = ordenados.slice((safePage - 1) * pageSize, safePage * pageSize)

  // Cada clic: pendientes primero → aprobados primero → sin orden. Vuelve a la primera página.
  const cambiarOrdenEstado = () => {
    setOrdenEstado(actual => actual === null ? "asc" : actual === "asc" ? "desc" : null)
    setPage(1)
  }

  const total = asignados.length
  const percent = (count: number) => `${total ? Math.round((count / total) * 100) : 0}% del total`
  const summary = [
    { label: "Asignados", value: total, detail: "Según su puesto" },
    ...ESTADOS.map(({ estado, plural, tone }) => {
      const count = asignados.filter(row => row.estado === estado).length
      return { label: plural, value: count, detail: percent(count), tone }
    }),
  ]


  // En la ruta del header: "Cursos" (el apartado) se vuelve clic para regresar a la lista.
  useHeaderTrail(2, junto ? [] : [{ label: nombrePropio(course.name) }], junto ? undefined : onBack)

  return (
    <div className="space-y-4">
      {/* La búsqueda vive en la lupa del header, como en el resto de /plantilla (design.md). */}
      {junto ? (
        <div className="flex items-center gap-2">
          <SearchInput className="flex-1" label="Buscar empleado del curso" placeholder="Buscar empleado…" value={search}
            onValueChange={(value) => { setSearch(value); setPage(1) }} />
          {action}
        </div>
      ) : (
        <HeaderSearch
          label="Buscar empleado del curso"
          placeholder="Buscar empleado…"
          value={search}
          onValueChange={(value) => { setSearch(value); setPage(1) }}
        />
      )}

      {/* El nombre del curso y el regreso a la lista van en la ruta del header (Plantilla / Cursos / curso). */}
      <h2 className="sr-only">{nombrePropio(course.name)}</h2>

      <SummaryStrip items={summary} />

      {loadingDetails ? (
        <Card className="overflow-hidden">
          <Table aria-label={`Cargando empleados asignados a ${nombrePropio(course.name)}`} aria-busy="true" className="table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Empleado</TableHead>
                <TableHead scope="col" className="hidden md:table-cell">Puesto</TableHead>
                <TableHead scope="col" className="hidden w-32 sm:table-cell">Fecha</TableHead>
                <TableHead scope="col" className="w-36 text-right">Calificación</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableLoadingRows rows={6} columns={[undefined, "hidden md:table-cell", "hidden w-32 sm:table-cell", "w-36 text-right"]} />
            </TableBody>
          </Table>
        </Card>
      ) : filtered.length === 0 ? (
        <EmptyState>
          {total === 0 ? "Ningún empleado tiene este curso asignado." : "No se encontraron empleados con esa búsqueda."}
        </EmptyState>
      ) : (
        <Card ref={tablaRef} className="overflow-hidden">
          <Table className="table-fixed">
            <caption className="sr-only">Empleados asignados a {nombrePropio(course.name)}</caption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Empleado</TableHead>
                <TableHead scope="col" className="hidden md:table-cell">Puesto</TableHead>
                <TableHead scope="col" className="hidden w-32 sm:table-cell">Fecha</TableHead>
                <TableHead scope="col" className="w-36 text-right" aria-sort={tableAriaSort(ordenEstado)}>
                  <TableSortButton direction={ordenEstado} onClick={cambiarOrdenEstado} className="ml-auto"
                    title={ordenEstado === null ? "Pendientes primero" : ordenEstado === "asc" ? "Aprobados primero" : "Quitar orden"}>
                    Calificación
                  </TableSortButton>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginated.map(row => {
                const meta = ESTADO_META[row.estado]
                const tieneCalificacion = row.calificacion != null
                return (
                  <TableRow key={row.id}>
                    <TableCell>
                      <span className="block truncate text-label-sm text-foreground">{nombrePropio(row.nombre)}</span>
                      <span className="block truncate text-body-sm text-muted-foreground md:hidden">
                        {nombrePropio(row.puesto) ?? "-"}
                        <span className="sm:hidden"> · {formatDate(row.fecha)}</span>
                      </span>
                    </TableCell>
                    <TableCell className="hidden truncate text-body-sm text-muted-foreground md:table-cell">{nombrePropio(row.puesto) ?? "-"}</TableCell>
                    <TableCell className="hidden text-body-sm text-muted-foreground sm:table-cell">{formatDate(row.fecha)}</TableCell>
                    <TableCell className="text-right">
                      <Pista texto={meta.label}>
                        <Badge variant={meta.variant} size="sm" className="justify-end">
                          {tieneCalificacion ? row.calificacion : meta.label}
                          {tieneCalificacion && <span className="sr-only"> ({meta.label})</span>}
                        </Badge>
                      </Pista>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          <TablePagination page={safePage} pageSize={pageSize} total={filtered.length} onPageChange={setPage} label="Paginación de empleados del curso" />
        </Card>
      )}
    </div>
  )
}
