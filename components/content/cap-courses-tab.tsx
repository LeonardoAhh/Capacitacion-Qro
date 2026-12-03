"use client"
import { TablePagination } from "@/components/ui/table-pagination"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useState, useMemo } from "react"
import { EllipsisVertical, Pencil, Plus } from "lucide-react"
import { Skeleton } from "@/components/ui/skeleton"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { HeaderSearch } from "@/components/ui/header-search"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { CapCourseDetailView } from "@/components/content/cap-course-detail-view"
import type { Course, Position, PositionCourse, Employee, EmployeeCourse } from "@/lib/hooks"
import { useFilasQueCaben } from "@/lib/hooks/useFilasQueCaben"

const PAGE_SIZE = 12
const HEAD = "whitespace-nowrap text-eyebrow uppercase"
const SKELETON_COURSE_WIDTHS = ["w-64", "w-48", "w-72", "w-52", "w-40", "w-56"] as const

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
}

function CoursesTableSkeleton({ rows = PAGE_SIZE }: { rows?: number }) {
  return (
    <Card className="overflow-hidden">
      <Table aria-label="Cargando cursos" aria-busy="true" className="table-fixed">
        <TableHeader className="bg-muted/50">
          <TableRow className="hover:bg-transparent">
            <TableHead scope="col" className={HEAD}>Curso</TableHead>
            <TableHead scope="col" className={cn(HEAD, "hidden w-40 sm:table-cell")}>Tipo</TableHead>
            <TableHead scope="col" className={cn(HEAD, "hidden w-24 text-right md:table-cell")}>Duración</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: rows }, (_, index) => (
            <TableRow key={index} aria-hidden="true" className="hover:bg-transparent">
              <TableCell>
                <Skeleton className={cn("h-4 max-w-full", SKELETON_COURSE_WIDTHS[index % SKELETON_COURSE_WIDTHS.length])} />
                <Skeleton className="mt-1.5 h-3.5 w-24 sm:hidden" />
              </TableCell>
              <TableCell className="hidden w-40 sm:table-cell">
                <Skeleton className="h-3.5 w-20" />
              </TableCell>
              <TableCell className="hidden w-24 md:table-cell">
                <Skeleton className="ml-auto h-3.5 w-10" />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  )
}

export function CapCoursesTab({
  courses, loadingCourses, loadingDetails = false, isReadOnly, positions, positionCourses, employees, empCourses, onNewCourse, onEditCourse,
}: CapCoursesTabProps) {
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

  return (
    <div className="space-y-4">
      {/* Nuevo curso y paginación a la derecha (Auditoría, Reporte y Formato IT están en las acciones rápidas). */}
      {!selectedCourse && (
        <>
          <HeaderSearch
            label="Buscar curso"
            placeholder="Buscar curso…"
            value={courseSearch}
            onValueChange={(value) => { setCourseSearch(value); setCoursePage(1) }}
          />
          <div className="@container flex flex-wrap items-center gap-2">
            <div className="ml-auto flex items-center gap-2">
              {!isReadOnly && (
                <Button size="sm" className="touch-target" onClick={onNewCourse} aria-label="Nuevo curso">
                  <Plus aria-hidden="true" />
                  <span className="hidden @3xl:inline">Nuevo curso</span>
                </Button>
              )}
            </div>
          </div>
        </>
      )}

      {loadingCourses ? (
        <CoursesTableSkeleton rows={pageSize} />
      ) : (
        <div key={selectedCourse ? "detail" : "list"} className="step-enter">
          {selectedCourse ? (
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
            <p className="rounded-xl border border-dashed px-(--card-padding) py-12 text-center text-body-md text-muted-foreground">
              {courses.length === 0
                ? "Aún no hay cursos registrados."
                : "No se encontraron cursos."}
            </p>
          ) : (
            <Card ref={tablaRef} className="overflow-hidden">
              <Table className="table-fixed">
                <caption className="sr-only">Cursos; abre uno para ver su detalle</caption>
                <TableHeader className="bg-muted/50">
                  <TableRow className="hover:bg-transparent">
                    <TableHead scope="col" className={HEAD}>Curso</TableHead>
                    <TableHead scope="col" className={cn(HEAD, "hidden w-40 sm:table-cell")}>Tipo</TableHead>
                    <TableHead scope="col" className={cn(HEAD, "hidden w-24 text-right md:table-cell")}>Duración</TableHead>
                    {!isReadOnly && <TableHead scope="col" className="w-14 px-1"><span className="sr-only">Acciones</span></TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginated.map(course => (
                    <TableRow key={course.id} className="cursor-pointer" onClick={() => setSelectedCourseId(course.id)}>
                      <TableCell>
                        <button type="button" onClick={event => { event.stopPropagation(); setSelectedCourseId(course.id) }}
                          className="block w-full truncate rounded-sm text-left text-label-sm text-foreground">
                          {nombrePropio(course.name)}
                        </button>
                        {course.tipo && <span className="block truncate text-body-sm text-muted-foreground sm:hidden">{course.tipo}</span>}
                      </TableCell>
                      <TableCell className="hidden truncate text-body-sm text-muted-foreground sm:table-cell">{course.tipo ?? "-"}</TableCell>
                      <TableCell className="hidden text-right text-body-sm tabular-nums text-muted-foreground md:table-cell">
                        {course.duration_hours != null ? `${course.duration_hours} h` : "-"}
                      </TableCell>
                      {!isReadOnly && (
                        // Sin padding vertical: el botón de 44px no debe hacer la fila más alta que el nombre.
                        <TableCell className="px-1 py-0 text-center" onClick={event => event.stopPropagation()}>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="text-muted-foreground" aria-label={`Más opciones para ${nombrePropio(course.name)}`}>
                                <EllipsisVertical aria-hidden="true" />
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
                  ))}
                </TableBody>
              </Table>
              <TablePagination page={safePage} pageSize={pageSize} total={filtered.length} onPageChange={setCoursePage} label="Paginación de cursos" />
            </Card>
          )}
        </div>
      )}

    </div>
  )
}
