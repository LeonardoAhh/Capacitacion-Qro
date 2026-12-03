"use client"
import { TablePagination } from "@/components/ui/table-pagination"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useState, useMemo } from "react"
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
import { cn } from "@/lib/utils"
import { useFilasQueCaben } from "@/lib/hooks/useFilasQueCaben"

const PAGE_SIZE = 12
const PUESTOS_RETURN_STATE_KEY = "plantilla:puestos-return-state"
const HEAD = "whitespace-nowrap text-eyebrow uppercase"

interface CapPositionsTabProps {
  departments: Department[]
  positions: Position[]
  loadingPositions: boolean
  isReadOnly: boolean
  onNewPosition: () => void
  onEditPosition: (position: Position) => void
}

export function CapPositionsTab({
  departments, positions, loadingPositions, isReadOnly, onNewPosition, onEditPosition,
}: CapPositionsTabProps) {
  const router = useRouter()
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
            <Button size="sm" className="touch-target" onClick={onNewPosition} aria-label="Nuevo puesto">
              <Plus aria-hidden="true" />
              <span className="hidden @3xl:inline">Nuevo puesto</span>
            </Button>
          )}
        </div>
      </div>

      {loadingPositions ? (
        <div className="space-y-2" role="status" aria-label="Cargando puestos">
          {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-(--control-height) w-full" />)}
        </div>
      ) : filtered.length === 0 ? (
        <p className="rounded-xl border border-dashed px-(--card-padding) py-12 text-center text-body-md text-muted-foreground">
          {positions.length === 0
            ? "Aún no hay puestos registrados."
            : "No se encontraron puestos con ese filtro."}
        </p>
      ) : (
        <Card ref={tablaRef} className="overflow-hidden">
          <Table className="table-fixed">
            <caption className="sr-only">Puestos; abre uno para ver sus cursos</caption>
            <TableHeader className="bg-muted/50">
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col" className={HEAD}>Puesto</TableHead>
                <TableHead scope="col" className={cn(HEAD, "hidden w-56 sm:table-cell")}>Departamento</TableHead>
                {!isReadOnly && <TableHead scope="col" className="w-14 px-1"><span className="sr-only">Acciones</span></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginated.map(pos => {
                const href = puestoCursosHref(pos.id, "plantilla")
                const dept = nombrePropio(getDeptName(pos))
                return (
                  <TableRow key={pos.id} className="cursor-pointer" onClick={() => { abrirPuesto(); router.push(href) }}>
                    <TableCell>
                      <Link href={href} onClick={event => { event.stopPropagation(); abrirPuesto() }} aria-label={`Ver cursos de ${nombrePropio(pos.name)}`}
                        className="block truncate rounded-sm text-label-sm text-foreground">
                        {nombrePropio(pos.name)}
                      </Link>
                      {dept && <span className="block truncate text-body-sm text-muted-foreground sm:hidden">{dept}</span>}
                    </TableCell>
                    <TableCell className="hidden truncate text-body-sm text-muted-foreground sm:table-cell">{dept ?? "-"}</TableCell>
                    {!isReadOnly && (
                      // Sin padding vertical: el botón de 44px no debe hacer la fila más alta que el nombre.
                      <TableCell className="px-1 py-0 text-center" onClick={event => event.stopPropagation()}>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="text-muted-foreground" aria-label={`Más opciones para ${nombrePropio(pos.name)}`}>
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
      )}
    </div>
  )
}
