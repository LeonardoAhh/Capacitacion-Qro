"use client"
import { EmptyState } from "@/components/ui/empty-state"
import { TablePagination } from "@/components/ui/table-pagination"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useState, useMemo, type ReactNode } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Building2, EllipsisVertical, Pencil, Plus } from "lucide-react"
import { Skeleton } from "@/components/ui/skeleton"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { HeaderSearch } from "@/components/ui/header-search"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  DEFAULT_FILTER_OPERATORS,
  FilterBar,
  matchesFilterTokens,
  type Filter,
  type FilterFieldDef,
} from "@/components/ui/filter-token-bar"
import type { Department, Position } from "@/lib/hooks"
import { puestoCursosHref } from "@/components/content/plantilla-paths"
import { useRegresoPlantilla } from "@/components/content/plantilla-return-state"
import { useFilasQueCaben } from "@/lib/hooks/useFilasQueCaben"
import { useMediaQuery } from "@/lib/hooks/useMediaQuery"
import { SIDE_PANEL_QUERY } from "@/components/ui/side-panel"
import { CapPuestoCursosPage } from "@/components/content/cap-puesto-cursos-page"

const PAGE_SIZE = 12
const PUESTOS_RETURN_STATE_KEY = "plantilla:puestos-return-state"

interface CapPositionsTabProps {
  departments: Department[]
  positions: Position[]
  loadingPositions: boolean
  isReadOnly: boolean
  onNewPosition: () => void
  onEditPosition: (position: Position) => void
  /** Ficha abierta junto al contenido, debajo de la barra de búsqueda y acciones. */
  ficha?: ReactNode
  /** Con la ficha abierta se oculta el detalle del puesto: lista y ficha, no tres columnas. */
  conFicha?: boolean
}

/**
 * Puestos del catálogo. Desde lg la lista va a la izquierda y los cursos del puesto elegido a la
 * derecha; en pantallas angostas cada puesto abre su página de cursos.
 */

export function CapPositionsTab({
  departments, positions, loadingPositions, isReadOnly, onNewPosition, onEditPosition, ficha, conFicha = false,
}: CapPositionsTabProps) {
  const router = useRouter()
  const ladoALado = useMediaQuery(SIDE_PANEL_QUERY)
  const [elegidoId, setElegidoId] = useState<string | null>(null)
  const [posSearch, setPosSearch] = useState("")
  const [filters, setFilters] = useState<Filter[]>([])
  const [posPage, setPosPage] = useState(1)

  // De vuelta de los cursos de un puesto: búsqueda, filtros, página y scroll como se dejaron.
  const guardarRegreso = useRegresoPlantilla(PUESTOS_RETURN_STATE_KEY, !loadingPositions, vista => {
    setPosSearch(vista.search)
    setFilters(vista.filters)
    setPosPage(vista.page)
  })

  // Buscar o filtrar regresa a la primera página.
  const buscar = (value: string) => { setPosSearch(value); setPosPage(1) }
  const filtrar = (value: Filter[]) => { setFilters(value); setPosPage(1) }

  const filterFields = useMemo<FilterFieldDef[]>(() => [
    {
      id: "departamento",
      label: "Departamento",
      icon: <Building2 aria-hidden="true" />,
      operators: DEFAULT_FILTER_OPERATORS,
      options: departments.map((d) => ({ value: d.id, label: nombrePropio(d.name) })),
    },
  ], [departments])

  const getDeptName = (p: Position): string | undefined =>
    (p.department as { name?: string } | null | undefined)?.name

  const filtered = positions.filter((p) => {
    const matchesTokens = matchesFilterTokens(filters, (fieldId) =>
      fieldId === "departamento" ? p.department_id : null,
    )
    if (!matchesTokens) return false
    const query = posSearch.toLowerCase()
    if (!query) return true
    return p.name.toLowerCase().includes(query) || (getDeptName(p) ?? "").toLowerCase().includes(query)
  })

  const [tablaRef, pageSize] = useFilasQueCaben(PAGE_SIZE)
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage   = Math.min(posPage, totalPages)
  const paginated  = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const abrirPuesto = () => guardarRegreso({ search: posSearch, filters, page: safePage })
  // Lado a lado siempre hay uno a la vista: el elegido si sigue en la página, si no el primero.
  const elegido = ladoALado ? paginated.find(pos => pos.id === elegidoId) ?? paginated[0] ?? null : null
  const conDetalle = Boolean(elegido) && !conFicha

  return (
    <div className="space-y-4">
      <HeaderSearch
        label="Buscar puesto"
        placeholder="Buscar puesto…"
        value={posSearch}
        onValueChange={buscar}
      />
      <div className="@container flex flex-wrap items-center gap-2">
        <FilterBar
          fields={filterFields}
          value={filters}
          onChange={filtrar}
          aria-label="Filtros de puestos"
        />
        <div className="ml-auto flex items-center gap-2">
          {!isReadOnly && (
            <Button size="sm" onClick={onNewPosition} aria-label="Nuevo puesto">
              <Plus aria-hidden="true" />
              <span className="hidden @3xl:inline">Nuevo puesto</span>
            </Button>
          )}
        </div>
      </div>

      {/* La ficha empieza a la altura del contenido, no de la barra. */}
      <div className="flex min-w-0 items-start">
      <div className="min-w-0 flex-1">
      {loadingPositions ? (
        <div className="space-y-2" role="status" aria-label="Cargando puestos">
          {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-(--control-height) w-full" />)}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState>
          {positions.length === 0
            ? "Aún no hay puestos registrados."
            : "No se encontraron puestos con ese filtro."}
        </EmptyState>
      ) : (
        <div className={conDetalle ? "grid items-start gap-6 dense:gap-4 grid-cols-[minmax(0,24rem)_minmax(0,1fr)]" : undefined}>
        <Card ref={tablaRef} className="overflow-hidden">
          <Table className="table-fixed">
            <caption className="sr-only">Puestos; abre uno para ver sus cursos</caption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Puesto</TableHead>
                {!ladoALado && <TableHead scope="col" className="hidden w-56 sm:table-cell">Departamento</TableHead>}
                {!isReadOnly && <TableHead scope="col" className="w-14 px-1"><span className="sr-only">Acciones</span></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginated.map(pos => {
                const href = puestoCursosHref(pos.id, "plantilla")
                const dept = nombrePropio(getDeptName(pos))
                const actual = elegido?.id === pos.id
                return (
                  <TableRow key={pos.id} className="cursor-pointer" data-state={actual && conDetalle ? "selected" : undefined}
                    onClick={() => { if (ladoALado) setElegidoId(pos.id); else { abrirPuesto(); router.push(href) } }}>
                    <TableCell>
                      {ladoALado ? (
                        <button type="button" onClick={event => { event.stopPropagation(); setElegidoId(pos.id) }}
                          aria-label={`Ver cursos de ${nombrePropio(pos.name)}`} aria-current={(actual && conDetalle) || undefined}
                          className="block w-full truncate rounded-md text-left text-label-sm text-foreground">
                          {nombrePropio(pos.name)}
                        </button>
                      ) : (
                        <Link href={href} onClick={event => { event.stopPropagation(); abrirPuesto() }} aria-label={`Ver cursos de ${nombrePropio(pos.name)}`}
                          className="block truncate rounded-md text-label-sm text-foreground">
                          {nombrePropio(pos.name)}
                        </Link>
                      )}
                      {dept && <span className={ladoALado ? "block truncate text-body-sm text-muted-foreground" : "block truncate text-body-sm text-muted-foreground sm:hidden"}>{dept}</span>}
                    </TableCell>
                    {!ladoALado && <TableCell className="hidden truncate text-body-sm text-muted-foreground sm:table-cell">{dept ?? "-"}</TableCell>}
                    {!isReadOnly && (
                      // Sin padding vertical: el botón de 44px no debe hacer la fila más alta que el nombre.
                      <TableCell className="px-1 py-0 text-center" onClick={event => event.stopPropagation()}>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" aria-label={`Más opciones para ${nombrePropio(pos.name)}`}>
                              <EllipsisVertical aria-hidden="true" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => onEditPosition(pos)}><Pencil aria-hidden="true" />Editar</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    )}
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          <TablePagination page={safePage} pageSize={pageSize} total={filtered.length} onPageChange={setPosPage} label="Paginación de puestos" />
        </Card>
        {conDetalle && elegido && <CapPuestoCursosPage key={elegido.id} puestoId={elegido.id} junto />}
        </div>
      )}
      </div>
      {ficha}
      </div>
    </div>
  )
}
