"use client"
import { EmptyState } from "@/components/ui/empty-state"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useState, useMemo, type ReactNode } from "react"
import Link from "next/link"
import {
  Briefcase,
  Building2,
  ClipboardList,
  LayoutList,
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
import { DataTable, DataTableColumnsMenu, dataTableColumns, useDataTable, useDataTableVisibility } from "@/components/ui/data-table"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import {
  DEFAULT_FILTER_OPERATORS,
  FilterBar,
  matchesFilterTokens,
  type Filter,
  type FilterFieldDef,
} from "@/components/ui/filter-token-bar"
import { REGISTROS_SECCIONES, perfilPuestoHref, registrosEmpleadoHref } from "@/components/content/plantilla-paths"
import { useRegresoPlantilla } from "@/components/content/plantilla-return-state"
import { TURNOS } from "@/lib/catalogo"
import { useCatalogoOrganizacional } from "@/lib/hooks/useCatalogoOrganizacional"
import { formatFechaCorta, hoyISO, isoATexto } from "@/lib/fechas"
import { evalStatus, requiereAtencion, type Employee, type EvalStatus, type NuevoIngreso } from "@/lib/hooks"
import { useRole } from "@/lib/hooks/useRole"
import { useFilasQueCaben } from "@/lib/hooks/useFilasQueCaben"

const PAGE_SIZE = 12
const EMPLEADOS_RETURN_STATE_KEY = "plantilla:empleados-return-state"

const INGRESO_OPTIONS = [
  { value: "nuevos-ingresos", label: "Nuevos ingresos" },
  { value: "atencion", label: "Con atención" },
] as const

const COMPROMISOS_OPTION = { value: "compromisos", label: "Con compromisos" } as const

function buildEmployeeFilterFields(departamentos: string[], areas: string[], puestos: string[], includeCommitments: boolean): FilterFieldDef[] {
  return [
    {
      id: "departamento",
      label: "Departamento",
      icon: <Building2 aria-hidden="true" />,
      operators: DEFAULT_FILTER_OPERATORS,
      options: departamentos.map((d) => ({ value: d, label: nombrePropio(d) })),
    },
    {
      id: "area",
      label: "Área",
      icon: <LayoutList aria-hidden="true" />,
      operators: DEFAULT_FILTER_OPERATORS,
      options: areas.map((a) => ({ value: a, label: nombrePropio(a) })),
    },
    {
      id: "puesto",
      label: "Puesto",
      icon: <Briefcase aria-hidden="true" />,
      operators: DEFAULT_FILTER_OPERATORS,
      options: puestos.map((p) => ({ value: p, label: nombrePropio(p) })),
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
      options: [
        ...INGRESO_OPTIONS.map((o) => ({ value: o.value, label: o.label })),
        ...(includeCommitments ? [COMPROMISOS_OPTION] : []),
      ],
    },
  ]
}

/** Pantallas de cada empleado, en el orden del menú. Las que piden número se omiten sin él. */
function employeeLinks(emp: Employee): { href: string; label: string; icon: LucideIcon }[] {
  return [
    // Incidencias, actas, incumplimientos, retardos y omisiones: una página con apartados internos.
    ...(emp.numero ? [
      { href: registrosEmpleadoHref(emp.numero, REGISTROS_SECCIONES[0], "plantilla"), label: "Incidencias", icon: FolderOpen },
    ] : []),
    ...(emp.numero ? [{ href: perfilPuestoHref(emp.numero, "plantilla"), label: "Perfil de Puesto", icon: ClipboardList }] : []),
  ]
}

interface CapHistorialTabProps {
  employees: Employee[]
  /** Seguimiento de ingreso por número de empleado. */
  ingresos: ReadonlyMap<string, NuevoIngreso>
  /** Números de empleado con compromisos registrados en evaluaciones de desempeño. */
  compromisosNumeros?: ReadonlySet<string>
  loadingEmployees: boolean
  /** Alta, pendientes e incidencias (solo quien edita). */
  acciones?: ReactNode
  /** Ficha del empleado: ver, editar, seguimiento y eliminar en un solo modal. */
  onViewEmployee: (emp: Employee, visibleIds?: string[]) => void
  /** Matriz de capacitación del empleado (requeridos e historial) en modal flotante. */
  onViewMatriz: (emp: Employee, visibleIds?: string[]) => void
  /** Historial de evaluaciones de desempeño del empleado en modal (solo roles con supervisión). */
  onViewEvaluations?: (emp: Employee, visibleIds?: string[]) => void
  /** Quien edita lee "Editar"; quien consulta, "Ver detalles". */
  canEdit: boolean
  /** Empleado recién eliminado: su fila muestra el aviso y cae antes de salir de la tabla. */
  removingId?: string | null
  onRemoved?: (id: string) => void
  /** Con la ficha abierta junto a la tabla quedan solo empleado, ingreso y acciones; lo elegido en Columnas no cambia. */
  conFicha?: boolean
  /** Ficha abierta junto al contenido, debajo de la barra de búsqueda y acciones. */
  ficha?: ReactNode
}

const OCULTAS_CON_FICHA = Object.fromEntries(
  ["puesto", "departamento", "area", "fin-contrato", "eval-1", "eval-2", "eval-3"].map(id => [id, false]),
)

function ingresoDeEmpleado(ingresos: ReadonlyMap<string, NuevoIngreso>, emp: Employee) {
  return emp.numero ? ingresos.get(emp.numero) : undefined
}

/** Color de cada evaluación: solo lo que pide atención se resalta. */
const EVAL_TONE: Record<EvalStatus, string> = {
  completada: "text-foreground",
  disponible: "text-success",
  proxima: "text-warning-deep",
  hoy: "text-warning-deep",
  vencida: "text-destructive",
  pendiente: "text-foreground",
}

/** Fecha de una evaluación de nuevo ingreso, con el color de su estado como en el seguimiento; "—" sin fecha o en planta. */
function FechaEvaluacion({ ingreso, numero }: { ingreso: NuevoIngreso | undefined; numero: 1 | 2 | 3 }) {
  const fecha = ingreso?.[`eval_${numero}_fecha`]
  if (!ingreso || !fecha) return <span className="text-muted-foreground">—</span>
  const status = evalStatus(fecha, ingreso[`eval_${numero}_calificacion`], numero)
  return <time dateTime={fecha} className={EVAL_TONE[status]}>{isoATexto(fecha)}</time>
}

export function CapHistorialTab({
  employees, ingresos, compromisosNumeros, loadingEmployees, acciones, onViewEmployee, onViewMatriz, onViewEvaluations, canEdit, removingId = null, onRemoved, conFicha = false, ficha,
}: CapHistorialTabProps) {
  const { canAccess } = useRole()
  const includeCommitments = compromisosNumeros !== undefined
  const { catalogo } = useCatalogoOrganizacional()
  // Áreas y puestos que hoy tiene algún empleado: el filtro no ofrece opciones que no traen a nadie.
  const { areas, puestos } = useMemo(() => {
    const distintos = (valores: (string | null)[]) =>
      [...new Set(valores.filter((v): v is string => Boolean(v)))].sort((a, b) => a.localeCompare(b, "es"))
    return { areas: distintos(employees.map(e => e.area)), puestos: distintos(employees.map(e => e.puesto)) }
  }, [employees])
  const filterFields = useMemo(
    () => buildEmployeeFilterFields(Object.keys(catalogo.jerarquia), areas, puestos, includeCommitments),
    [catalogo, areas, puestos, includeCommitments],
  )
  const [empSearch, setEmpSearch] = useState("")
  // Llegada desde enlace con filtro (?filtro=...): abre con ese filtro aplicado.
  const [filters, setFilters] = useState<Filter[]>(() => {
    if (typeof window === "undefined") return []
    const pedido = new URLSearchParams(window.location.search).get("filtro")
    if (pedido === "nuevos-ingresos" || pedido === "atencion" || (pedido === "compromisos" && includeCommitments)) {
      return [{ id: "url-ingreso", field: "ingreso", operator: "is", values: [pedido] }]
    }
    return []
  })
  const [empPage, setEmpPage] = useState(1)

  // De vuelta de Registros: búsqueda, filtros, página y scroll como se dejaron.
  const guardarRegreso = useRegresoPlantilla(EMPLEADOS_RETURN_STATE_KEY, !loadingEmployees, vista => {
    setEmpSearch(vista.search)
    setFilters(vista.filters)
    setEmpPage(vista.page)
  })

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
          !(e.area ?? "").toLowerCase().includes(query) &&
          !(e.puesto ?? "").toLowerCase().includes(query)
        ) {
          return false
        }
        return matchesFilterTokens(filters, (fieldId) => {
          if (fieldId === "departamento") return e.departamento ?? ""
          if (fieldId === "area") return e.area ?? ""
          if (fieldId === "puesto") return e.puesto ?? ""
          if (fieldId === "turno") return e.turno ?? ""
          if (fieldId === "ingreso") {
            const tags: string[] = []
            const ingreso = ingresoDeEmpleado(ingresos, e)
            if (ingreso) {
              tags.push("nuevos-ingresos")
              if (requiereAtencion(ingreso)) tags.push("atencion")
            }
            if (e.numero && compromisosNumeros?.has(e.numero)) {
              tags.push("compromisos")
            }
            return tags
          }
          return null
        })
      })
      .sort((a, b) => parseInt(b.numero ?? "0", 10) - parseInt(a.numero ?? "0", 10))
  }, [employees, empSearch, filters, ingresos, compromisosNumeros])

  const [tablaRef, pageSize] = useFilasQueCaben(PAGE_SIZE)
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(empPage, totalPages)
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const hoy = hoyISO()
  const column = dataTableColumns<Employee>()
  const columns = [
    column.display({
      id: "empleado",
      header: "Empleado",
      enableHiding: false,
      meta: { minWidth: 16 },
      cell: ({ row, table }) => {
        const emp = row.original
        // En celular, debajo del nombre: puesto, departamento y área, si la persona no los ocultó.
        const visible = (id: string) => table.getColumn(id)?.getIsVisible() ?? false
        return (
          <EmployeeCell numero={emp.numero} nombre={emp.nombre} hidden={[
            ...(visible("puesto") ? [{ text: emp.puesto, from: "md" as const }] : []),
            ...(visible("departamento") ? [{ text: emp.departamento, from: "md" as const }] : []),
            ...(visible("area") ? [{ text: emp.area, from: "md" as const }] : []),
          ]} />
        )
      },
    }),
    column.display({
      id: "puesto",
      header: "Puesto",
      meta: { label: "Puesto", width: 14, cellClassName: "truncate text-body-sm text-muted-foreground" },
      cell: ({ row }) => nombrePropio(row.original.puesto) ?? "-",
    }),
    column.display({
      id: "departamento",
      header: "Departamento",
      meta: { label: "Departamento", width: 11, cellClassName: "truncate text-body-sm text-muted-foreground" },
      cell: ({ row }) => nombrePropio(row.original.departamento) ?? "-",
    }),
    column.display({
      id: "area",
      header: "Área",
      meta: { label: "Área", width: 11, cellClassName: "truncate text-body-sm text-muted-foreground" },
      cell: ({ row }) => nombrePropio(row.original.area) ?? "-",
    }),
    column.display({
      id: "ingreso",
      header: "Ingreso",
      meta: { label: "Ingreso", width: 11, mobile: true },
      cell: ({ row }) => {
        // Nuevos ingresos: su estado, en ámbar si algo de su seguimiento ya venció. Los demás: su fecha de ingreso.
        const ingreso = ingresoDe(row.original)
        if (!ingreso) {
          const fecha = row.original.fecha_ingreso
          return fecha
            ? <time dateTime={fecha} className="text-body-sm text-muted-foreground">{isoATexto(fecha)}</time>
            : <span className="text-body-sm text-muted-foreground">—</span>
        }
        return requiereAtencion(ingreso)
          ? <Badge variant="warning" size="sm">Atención</Badge>
          : <Badge variant="info" size="sm">Nuevo ingreso</Badge>
      },
    }),
    column.display({
      id: "fin-contrato",
      header: "Fin de contrato",
      meta: { label: "Fin de contrato", width: 9, cellClassName: "text-body-sm" },
      cell: ({ row }) => {
        // Solo los nuevos ingresos tienen contrato a prueba, en rojo si ya terminó; el resto es planta.
        const ingreso = ingresoDe(row.original)
        if (!ingreso || ingreso.tipo_contrato === "Indeterminado") return <span className="text-muted-foreground">Indeterminado</span>
        if (!ingreso.termino_contrato) return <span className="text-muted-foreground">—</span>
        const vencido = ingreso.termino_contrato < hoy
        return (
          <time dateTime={ingreso.termino_contrato} className={vencido ? "text-destructive" : "text-foreground"}>
            {formatFechaCorta(ingreso.termino_contrato)}
          </time>
        )
      },
    }),
    column.display({
      id: "eval-1",
      header: "Eval. 1",
      meta: { label: "1.ª evaluación", width: 7, cellClassName: "text-body-sm" },
      cell: ({ row }) => <FechaEvaluacion ingreso={ingresoDe(row.original)} numero={1} />,
    }),
    column.display({
      id: "eval-2",
      header: "Eval. 2",
      meta: { label: "2.ª evaluación", width: 7, cellClassName: "text-body-sm" },
      cell: ({ row }) => <FechaEvaluacion ingreso={ingresoDe(row.original)} numero={2} />,
    }),
    column.display({
      id: "eval-3",
      header: "Eval. 3",
      meta: { label: "3.ª evaluación", width: 7, cellClassName: "text-body-sm" },
      cell: ({ row }) => <FechaEvaluacion ingreso={ingresoDe(row.original)} numero={3} />,
    }),
    column.display({
      id: "acciones",
      header: () => <span className="sr-only">Acciones</span>,
      enableHiding: false,
      meta: { width: 3.5, headClassName: "px-1", cellClassName: "px-1 py-0 text-center" },
      cell: ({ row }) => {
        const emp = row.original
        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={`Más opciones para ${nombrePropio(emp.nombre)}`}>
                <EllipsisVertical aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {/* Ver, editar, seguimiento, matriz y borrar viven en modales; aquí solo enlaces a otras páginas. */}
              <DropdownMenuItem onSelect={() => onViewEmployee(emp, filtered.map(item => item.id))}>
                {canEdit ? <Pencil aria-hidden="true" /> : <IdCard aria-hidden="true" />}
                {canEdit ? "Editar" : "Ver detalles"}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onViewMatriz(emp, filtered.map(item => item.id))}>
                <LayoutGrid aria-hidden="true" />
                Matriz de capacitación
              </DropdownMenuItem>
              {onViewEvaluations && emp.numero && (
                <DropdownMenuItem
                  onSelect={() => onViewEvaluations(emp, filtered.filter(item => Boolean(item.numero)).map(item => item.id))}
                >
                  Evaluaciones
                </DropdownMenuItem>
              )}
              {/* Solo las pantallas que el rol puede abrir (lib/constants/roles). */}
              {employeeLinks(emp).filter(link => canAccess(link.href)).map(({ href, label, icon: Icon }) => (
                <DropdownMenuItem key={href} asChild>
                  <Link href={href} onClick={() => guardarRegreso({ search: empSearch, filters, page: safePage })}>
                    <Icon aria-hidden="true" />
                    {label}
                  </Link>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )
      },
    }),
  ]
  const elegidas = useDataTableVisibility("plantilla-empleados")
  const visibility = conFicha ? { ...elegidas, columnVisibility: { ...elegidas.columnVisibility, ...OCULTAS_CON_FICHA } } : elegidas
  const table = useDataTable({ data: paginated, columns, getRowId: emp => emp.id, visibility })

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
          fields={filterFields}
          value={filters}
          onChange={filtrar}
          aria-label="Filtros de empleados"
        />
        <div className="ml-auto flex items-center gap-2">
          {acciones}
          <DataTableColumnsMenu table={table} />
        </div>
      </div>

      {/* La ficha empieza a la altura del contenido, no de la barra. */}
      <div className="flex min-w-0 items-start">
      <div className="min-w-0 flex-1">
      {loadingEmployees ? (
        <div className="space-y-2" role="status" aria-label="Cargando empleados">
          {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-(--control-height) w-full" />)}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState>
          {employees.length === 0
            ? "Sin empleados registrados."
            : "No se encontraron empleados con esa búsqueda."}
        </EmptyState>
      ) : (
        <DataTable tablaRef={tablaRef}
          table={table}
          caption="Empleados"
          pagination={{ page: safePage, pageSize: pageSize, total: filtered.length, onPageChange: setEmpPage, label: "Paginación de empleados" }}
          rowOverride={(row, colSpan) => row.original.id === removingId
            ? <RemovedTableRow key={row.id} colSpan={colSpan} label="Empleado eliminado" onDone={() => onRemoved?.(row.original.id)} />
            : null}
        />
      )}
      </div>
      {ficha}
      </div>
    </div>
  )
}
