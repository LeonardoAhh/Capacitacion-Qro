"use client"
import { useState, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react"
import Link from "next/link"
import {
  Building2,
  Clock,
  EllipsisVertical,
  FolderOpen,
  IdCard,
  LayoutGrid,
  Pencil,
  UserCheck,
  type LucideIcon,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { EmployeeCell } from "@/components/ui/employee-cell"
import { RemovedTableRow } from "@/components/ui/removed-item"
import { Skeleton } from "@/components/ui/skeleton"
import { Button } from "@/components/ui/button"
import { HeaderSearch } from "@/components/ui/header-search"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { CompactPager } from "@/components/ui/compact-pager"
import {
  DEFAULT_FILTER_OPERATORS,
  FilterBar,
  matchesFilterTokens,
  type Filter,
  type FilterFieldDef,
} from "@/components/ui/filter-token-bar"
import { REGISTROS_SECCIONES, registrosEmpleadoHref } from "@/components/content/plantilla-paths"
import { CATALOGO_ORGANIZACIONAL, TURNOS } from "@/lib/catalogo"
import { requiereAtencion, type Employee, type NuevoIngreso } from "@/lib/hooks"
import { useRole } from "@/lib/hooks/useRole"
import { cn } from "@/lib/utils"

const PAGE_SIZE = 12
const HEAD = "whitespace-nowrap text-eyebrow uppercase"
const MATRIZ_RETURN_STATE_KEY = "plantilla:matriz-return-state"

interface MatrizReturnState {
  empSearch: string
  filters: Filter[]
  empPage: number
  mainScrollTop: number
  windowScrollY: number
}

const INGRESO_OPTIONS = [
  { value: "nuevos-ingresos", label: "Nuevos ingresos" },
  { value: "atencion", label: "Con atención" },
] as const

const EMPLOYEE_FILTER_FIELDS: FilterFieldDef[] = [
  {
    id: "departamento",
    label: "Departamento",
    icon: <Building2 aria-hidden="true" />,
    operators: DEFAULT_FILTER_OPERATORS,
    options: Object.keys(CATALOGO_ORGANIZACIONAL).map((d) => ({ value: d, label: d })),
  },
  {
    id: "turno",
    label: "Turno",
    icon: <Clock aria-hidden="true" />,
    operators: DEFAULT_FILTER_OPERATORS,
    options: TURNOS.map((t) => ({ value: t, label: t })),
  },
  {
    id: "ingreso",
    label: "Seguimiento",
    icon: <UserCheck aria-hidden="true" />,
    operators: DEFAULT_FILTER_OPERATORS,
    options: INGRESO_OPTIONS.map((o) => ({ value: o.value, label: o.label })),
  },
]

/** Pantallas de cada empleado, en el orden del menú. Las que piden número se omiten sin él. */
function employeeLinks(emp: Employee): { href: string; label: string; icon: LucideIcon; restoreOnReturn?: boolean }[] {
  return [
    { href: `/plantilla/matriz/${encodeURIComponent(emp.id)}?origen=plantilla`, label: "Matriz de capacitación", icon: LayoutGrid, restoreOnReturn: true },
    // Incidencias, actas, incumplimientos, retardos y omisiones: una página con apartados internos.
    ...(emp.numero ? [
      { href: registrosEmpleadoHref(emp.numero, REGISTROS_SECCIONES[0], "plantilla"), label: "Registros", icon: FolderOpen },
    ] : []),
  ]
}

function isFilter(value: unknown): value is Filter {
  if (typeof value !== "object" || value === null) return false
  const filter = value as Record<string, unknown>
  return typeof filter.id === "string" &&
    typeof filter.field === "string" &&
    typeof filter.operator === "string" &&
    Array.isArray(filter.values) &&
    filter.values.every(item => typeof item === "string") &&
    (filter.locked === undefined || typeof filter.locked === "boolean") &&
    (filter.readOnly === undefined || typeof filter.readOnly === "boolean")
}

/** Estado guardado al ir a la Matriz, tal cual; null en el servidor o si no hay. */
function readMatrizReturnRaw(): string | null {
  try {
    return sessionStorage.getItem(MATRIZ_RETURN_STATE_KEY)
  } catch {
    return null
  }
}

/** Se lee al hidratar; no avisa de cambios porque solo se escribe al salir de la página. */
const sinSuscripcion = () => () => {}

function parseMatrizReturnState(raw: string): MatrizReturnState | null {
  try {
    const value: unknown = JSON.parse(raw)
    if (typeof value !== "object" || value === null) return null
    const state = value as Record<string, unknown>
    const filters = Array.isArray(state.filters) ? state.filters.filter(isFilter) : null
    if (
      typeof state.empSearch !== "string" ||
      !filters ||
      !Array.isArray(state.filters) ||
      filters.length !== state.filters.length ||
      typeof state.empPage !== "number" ||
      !Number.isInteger(state.empPage) ||
      state.empPage < 1 ||
      typeof state.mainScrollTop !== "number" ||
      typeof state.windowScrollY !== "number"
    ) return null
    return {
      empSearch: state.empSearch,
      filters,
      empPage: state.empPage,
      mainScrollTop: state.mainScrollTop,
      windowScrollY: state.windowScrollY,
    }
  } catch (error) {
    console.error("Could not restore plantilla matrix return state:", error)
    return null
  }
}

interface CapHistorialTabProps {
  employees: Employee[]
  /** Seguimiento de ingreso por número de empleado. */
  ingresos: ReadonlyMap<string, NuevoIngreso>
  loadingEmployees: boolean
  /** Alta, pendientes e incidencias (solo quien edita). */
  acciones?: ReactNode
  /** Ficha del empleado: ver, editar, seguimiento y eliminar en un solo modal. */
  onViewEmployee: (emp: Employee) => void
  /** Quien edita lee "Editar"; quien consulta, "Ver detalles". */
  canEdit: boolean
  /** Empleado recién eliminado: su fila muestra el aviso y cae antes de salir de la tabla. */
  removingId?: string | null
  onRemoved?: (id: string) => void
}

function ingresoDeEmpleado(ingresos: ReadonlyMap<string, NuevoIngreso>, emp: Employee) {
  return emp.numero ? ingresos.get(emp.numero) : undefined
}

export function CapHistorialTab({
  employees, ingresos, loadingEmployees, acciones, onViewEmployee, canEdit, removingId = null, onRemoved,
}: CapHistorialTabProps) {
  const { canAccess } = useRole()
  const [empSearch, setEmpSearch] = useState("")
  // Llegada desde enlace viejo de /ingresos (?filtro=...): abre con ese filtro aplicado.
  const [filters, setFilters] = useState<Filter[]>(() => {
    if (typeof window === "undefined") return []
    const pedido = new URLSearchParams(window.location.search).get("filtro")
    if (pedido === "nuevos-ingresos" || pedido === "atencion") {
      return [{ id: "url-ingreso", field: "ingreso", operator: "is", values: [pedido] }]
    }
    return []
  })
  const [empPage, setEmpPage] = useState(1)
  const [restoreScroll, setRestoreScroll] = useState<{ main: number; window: number } | null>(null)

  // De vuelta de la Matriz: búsqueda, filtros, página y scroll como se dejaron. Se aplica en el
  // render (una vez por estado guardado) y el efecto lo borra para que no se repita.
  const savedReturn = useSyncExternalStore(sinSuscripcion, readMatrizReturnRaw, () => null)
  const [restoredFrom, setRestoredFrom] = useState<string | null>(null)
  if (savedReturn && savedReturn !== restoredFrom) {
    setRestoredFrom(savedReturn)
    const saved = parseMatrizReturnState(savedReturn)
    if (saved) {
      setEmpSearch(saved.empSearch)
      setFilters(saved.filters)
      setEmpPage(saved.empPage)
      setRestoreScroll({ main: saved.mainScrollTop, window: saved.windowScrollY })
    }
  }
  useEffect(() => {
    if (!restoredFrom) return
    try { sessionStorage.removeItem(MATRIZ_RETURN_STATE_KEY) } catch { /* no disponible */ }
  }, [restoredFrom])

  // Buscar o filtrar regresa a la primera página.
  const buscar = (value: string) => { setEmpSearch(value); setEmpPage(1) }
  const filtrar = (value: Filter[]) => { setFilters(value); setEmpPage(1) }

  const ingresoDe = (emp: Employee) => ingresoDeEmpleado(ingresos, emp)

  const filtered = useMemo(() => {
    const query = empSearch.toLowerCase()
    return employees
      .filter((e) => {
        if (
          query &&
          !e.nombre.toLowerCase().includes(query) &&
          !(e.numero ?? "").toLowerCase().includes(query) &&
          !(e.departamento ?? "").toLowerCase().includes(query) &&
          !(e.puesto ?? "").toLowerCase().includes(query)
        ) {
          return false
        }
        return matchesFilterTokens(filters, (fieldId) => {
          if (fieldId === "departamento") return e.departamento ?? ""
          if (fieldId === "turno") return e.turno ?? ""
          if (fieldId === "ingreso") {
            const ingreso = ingresoDeEmpleado(ingresos, e)
            if (!ingreso) return []
            return requiereAtencion(ingreso) ? ["nuevos-ingresos", "atencion"] : ["nuevos-ingresos"]
          }
          return null
        })
      })
      .sort((a, b) => parseInt(b.numero ?? "0", 10) - parseInt(a.numero ?? "0", 10))
  }, [employees, empSearch, filters, ingresos])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(empPage, totalPages)
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  useEffect(() => {
    if (!restoreScroll || loadingEmployees) return
    const frame = requestAnimationFrame(() => {
      const main = document.querySelector<HTMLElement>(".workspace-main")
      if (main) main.scrollTop = restoreScroll.main
      window.scrollTo(0, restoreScroll.window)
      setRestoreScroll(null)
    })
    return () => cancelAnimationFrame(frame)
  }, [employees.length, loadingEmployees, restoreScroll])

  const saveMatrizReturnState = () => {
    try {
      sessionStorage.setItem(MATRIZ_RETURN_STATE_KEY, JSON.stringify({
        empSearch,
        filters,
        empPage,
        mainScrollTop: document.querySelector<HTMLElement>(".workspace-main")?.scrollTop ?? 0,
        windowScrollY: window.scrollY,
      } satisfies MatrizReturnState))
    } catch (error) {
      console.error("Could not save plantilla matrix return state:", error)
    }
  }

  return (
    <div className="space-y-4">
      <HeaderSearch
        label="Buscar empleado"
        placeholder="Buscar empleado…"
        value={empSearch}
        onValueChange={buscar}
      />
      <div className="@container flex flex-wrap items-center gap-2">
        <FilterBar
          fields={EMPLOYEE_FILTER_FIELDS}
          value={filters}
          onChange={filtrar}
          aria-label="Filtros de empleados"
        />
        <div className="ml-auto flex items-center gap-2">
          {acciones}
          <CompactPager label="Paginación de empleados" page={safePage} totalPages={totalPages} onPageChange={setEmpPage} />
        </div>
      </div>

      {loadingEmployees ? (
        <div className="space-y-2" role="status" aria-label="Cargando empleados">
          {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-(--control-height) w-full" />)}
        </div>
      ) : filtered.length === 0 ? (
        <p className="rounded-xl border border-dashed px-(--card-padding) py-12 text-center text-body-md text-muted-foreground">
          {employees.length === 0
            ? "Sin empleados registrados."
            : "No se encontraron empleados con esa búsqueda."}
        </p>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <Table className="table-fixed">
            <caption className="sr-only">Empleados</caption>
            <TableHeader className="bg-muted/50">
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col" className={HEAD}>Empleado</TableHead>
                <TableHead scope="col" className={cn(HEAD, "hidden md:table-cell")}>Puesto</TableHead>
                <TableHead scope="col" className={cn(HEAD, "hidden w-44 lg:table-cell")}>Departamento</TableHead>
                <TableHead scope="col" className={cn(HEAD, "w-44")}>Ingreso</TableHead>
                <TableHead className="w-14 px-1"><span className="sr-only">Acciones</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginated.map(emp => {
                if (emp.id === removingId) {
                  return <RemovedTableRow key={emp.id} colSpan={5} label="Empleado eliminado" onDone={() => onRemoved?.(emp.id)} />
                }
                const ingreso = ingresoDe(emp)
                return (
                <TableRow key={emp.id}>
                  <TableCell>
                    <EmployeeCell numero={emp.numero} nombre={emp.nombre} hidden={[
                      { text: emp.puesto, from: "md" },
                      { text: emp.departamento, from: "lg" },
                    ]} />
                  </TableCell>
                  <TableCell className="hidden truncate text-body-sm text-muted-foreground md:table-cell">{emp.puesto ?? "-"}</TableCell>
                  <TableCell className="hidden truncate text-body-sm text-muted-foreground lg:table-cell">{emp.departamento ?? "-"}</TableCell>
                  <TableCell>
                    {/* Solo los nuevos ingresos; en ámbar si algo de su seguimiento ya venció. */}
                    {ingreso && (requiereAtencion(ingreso)
                      ? <Badge variant="warning" size="sm">Atención</Badge>
                      : <Badge variant="info" size="sm">Nuevo ingreso</Badge>)}
                  </TableCell>
                  <TableCell className="px-1 py-0 text-center">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="text-muted-foreground" aria-label={`Más opciones para ${emp.nombre}`}>
                          <EllipsisVertical aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {/* Ver, editar, seguimiento y borrar viven en la ficha; aquí solo los enlaces a otras páginas. */}
                        <DropdownMenuItem onSelect={() => onViewEmployee(emp)}>
                          {canEdit ? <Pencil aria-hidden="true" /> : <IdCard aria-hidden="true" />}
                          {canEdit ? "Editar" : "Ver detalles"}
                        </DropdownMenuItem>
                        {/* Solo las pantallas que el rol puede abrir (lib/constants/roles). */}
                        {employeeLinks(emp).filter(link => canAccess(link.href)).map(({ href, label, icon: Icon, restoreOnReturn }) => (
                          <DropdownMenuItem key={href} asChild>
                            <Link href={href} onClick={restoreOnReturn ? saveMatrizReturnState : undefined}>
                              <Icon aria-hidden="true" />
                              {label}
                            </Link>
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
