"use client"
import { EmptyState } from "@/components/ui/empty-state"
import { TablePagination } from "@/components/ui/table-pagination"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useState, useMemo, type ReactNode } from "react"
import { Ellipsis, Pencil, Plus } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { HeaderSearch } from "@/components/ui/header-search"
import { SectionNavFiltros } from "@/components/ui/section-nav-layout"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableLoadingRows } from "@/components/ui/table"
import { CapCourseDetailView } from "@/components/content/cap-course-detail-view"
import type { Course, Position, PositionCourse, Employee, EmployeeCourse } from "@/lib/hooks"
import { useFilasQueCaben } from "@/lib/hooks/useFilasQueCaben"
import { useMediaQuery } from "@/lib/hooks/useMediaQuery"
import { SIDE_PANEL_QUERY } from "@/components/ui/side-panel"

const PAGE_SIZE = 12

interface CapCoursesTabProps {
  courses: Course[]
  loadingCourses: boolean
  loadingDetails?: boolean
  isReadOnly: boolean
  positions: Position[]
  positionCourses: PositionCourse[]
  employees: Employee[]
  empCourses: EmployeeCourse[]
  onNewCourse: () => void
  onEditCourse: (course: Course) => void
  /** Ficha abierta junto al contenido, debajo de la barra de búsqueda y acciones. */
  ficha?: ReactNode
  /** Con la ficha abierta se oculta el detalle del curso: lista y ficha, no tres columnas. */
  conFicha?: boolean
}

function CoursesTableSkeleton({ rows = PAGE_SIZE }: { rows?: number }) {
  return (
    <Card className="overflow-hidden">
      <Table aria-label="Cargando cursos" aria-busy="true" className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Curso</TableHead>
            <TableHead scope="col" className="hidden w-40 sm:table-cell">Tipo</TableHead>
            <TableHead scope="col" className="hidden w-28 text-right md:table-cell">Duración</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableLoadingRows rows={rows} columns={[undefined, "hidden w-40 sm:table-cell", "hidden w-28 text-right md:table-cell"]} />
        </TableBody>
      </Table>
    </Card>
  )
}

export function CapCoursesTab({
  courses, loadingCourses, loadingDetails = false, isReadOnly, positions, positionCourses, employees, empCourses, onNewCourse, onEditCourse, ficha, conFicha = false,
}: CapCoursesTabProps) {
  const ladoALado = useMediaQuery(SIDE_PANEL_QUERY)
  const [courseSearch, setCourseSearch] = useState("")
  const [coursePage, setCoursePage] = useState(1)

  const filtered = courses.filter(c => c.name.toLowerCase().includes(courseSearch.toLowerCase()))
  const [tablaRef, pageSize] = useFilasQueCaben(PAGE_SIZE)
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(coursePage, totalPages)
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null)

  const selectedCourse = useMemo(() => {
    return courses.find(c => c.id === selectedCourseId) || null
  }, [courses, selectedCourseId])
  // Desde lg: lista a la izquierda y el curso elegido (o el primero de la página) a la derecha.
  const elegido = ladoALado ? paginated.find(c => c.id === selectedCourseId) ?? paginated[0] ?? null : null
  const conDetalle = Boolean(elegido) && !conFicha
  const enDetalle = !ladoALado && selectedCourse

  return (
    <div className="flex flex-col gap-4">
      {/* gap y no space-y: SectionNavFiltros es display:contents y no toma margen. */}
      {/* Nuevo curso y paginación a la derecha (Auditoría, Reporte y Formato IT están en las acciones rápidas). */}
      {!enDetalle && (
        <>
          <HeaderSearch
            label="Buscar curso"
            placeholder="Buscar curso…"
            value={courseSearch}
            onValueChange={(value) => { setCourseSearch(value); setCoursePage(1) }}
          />
          {/* En celular o con ficha abierta, el botón va arriba; lado a lado vive en la línea de Buscar empleado. */}
          {!isReadOnly && !conDetalle && (
            <SectionNavFiltros>
              <div className="@container flex items-center justify-end gap-2">
                <Button size="sm" onClick={onNewCourse} aria-label="Nuevo curso">
                  <Plus aria-hidden="true" />
                  <span className="hidden @3xl:inline">Nuevo curso</span>
                </Button>
              </div>
            </SectionNavFiltros>
          )}
        </>
      )}

      {/* La ficha empieza a la altura del contenido, no de la barra. */}
      <div className="flex min-w-0 items-start">
      <div className="min-w-0 flex-1">
      {loadingCourses ? (
        <CoursesTableSkeleton rows={pageSize} />
      ) : (
        <div key={enDetalle ? "detail" : "list"} className="step-enter">
          {enDetalle ? (
            <CapCourseDetailView
              course={selectedCourse}
              employees={employees}
              positions={positions}
              positionCourses={positionCourses}
              empCourses={empCourses}
              loadingDetails={loadingDetails}
              onBack={() => setSelectedCourseId(null)}
            />
          ) : filtered.length === 0 ? (
            <EmptyState ilustracion={courses.length === 0 ? "libro" : undefined}>
              {courses.length === 0
                ? "Aún no hay cursos registrados."
                : "No se encontraron cursos."}
            </EmptyState>
          ) : (
            <div className={conDetalle ? "grid items-start gap-6 dense:gap-4 grid-cols-[minmax(0,28rem)_minmax(0,1fr)]" : undefined}>
            <Card ref={tablaRef} className="overflow-hidden">
              <Table className="table-fixed">
                <caption className="sr-only">Cursos; abre uno para ver su detalle</caption>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Curso</TableHead>
                    {!ladoALado && <TableHead scope="col" className="hidden w-40 sm:table-cell">Tipo</TableHead>}
                    {!ladoALado && <TableHead scope="col" className="hidden w-28 text-right md:table-cell">Duración</TableHead>}
                    {!isReadOnly && <TableHead scope="col" className="w-14 px-1"><span className="sr-only">Acciones</span></TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginated.map(course => {
                    const actual = conDetalle && elegido?.id === course.id
                    // Junto al detalle, tipo y duración van bajo el nombre en lugar de columnas.
                    const meta = ladoALado
                      ? [course.tipo, course.duration_hours != null ? `${course.duration_hours} h` : null].filter(Boolean).join(" · ")
                      : course.tipo
                    return (
                    <TableRow key={course.id} className="cursor-pointer" data-state={actual ? "selected" : undefined} onClick={() => setSelectedCourseId(course.id)}>
                      <TableCell>
                        <button type="button" onClick={event => { event.stopPropagation(); setSelectedCourseId(course.id) }}
                          aria-current={actual || undefined}
                          className="block w-full truncate rounded-md text-left text-label-sm text-foreground">
                          {nombrePropio(course.name)}
                        </button>
                        {meta && <span className={ladoALado ? "block truncate text-body-sm text-muted-foreground" : "block truncate text-body-sm text-muted-foreground sm:hidden"}>{meta}</span>}
                      </TableCell>
                      {!ladoALado && <TableCell className="hidden truncate text-body-sm text-muted-foreground sm:table-cell">{course.tipo ?? "-"}</TableCell>}
                      {!ladoALado && (
                        <TableCell className="hidden text-right text-body-sm text-muted-foreground md:table-cell">
                          {course.duration_hours != null ? `${course.duration_hours} h` : "-"}
                        </TableCell>
                      )}
                      {!isReadOnly && (
                        // Sin padding vertical: el botón de 44px no debe hacer la fila más alta que el nombre.
                        <TableCell className="px-1 py-0 text-center" onClick={event => event.stopPropagation()}>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" aria-label={`Más opciones para ${nombrePropio(course.name)}`}>
                                <Ellipsis aria-hidden="true" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onSelect={() => onEditCourse(course)}>
                                <Pencil aria-hidden="true" />Editar
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      )}
                    </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
              <TablePagination page={safePage} pageSize={pageSize} total={filtered.length} onPageChange={setCoursePage} label="Paginación de cursos" />
            </Card>
            {conDetalle && elegido && (
              <CapCourseDetailView key={elegido.id} junto
                course={elegido}
                employees={employees}
                positions={positions}
                positionCourses={positionCourses}
                empCourses={empCourses}
                loadingDetails={loadingDetails}
                onBack={() => setSelectedCourseId(null)}
                action={!isReadOnly ? (
                  <Button className="shrink-0" onClick={onNewCourse}>
                    <Plus aria-hidden="true" />
                    Nuevo curso
                  </Button>
                ) : undefined}
              />
            )}
            </div>
          )}
        </div>
      )}
      </div>
      {ficha}
      </div>

    </div>
  )
}
