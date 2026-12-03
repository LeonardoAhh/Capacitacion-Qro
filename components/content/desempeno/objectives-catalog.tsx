"use client"

import { useMemo, useState } from "react"
import {
  ArrowDown,
  ArrowUp,
  Building2,
  Calendar,
  ChevronRight,
  Copy,
  CopyPlus,
  Layers,
  Pencil,
  Plus,
  Tag,
  Target,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { ErrorState } from "@/components/ui/error-state"
import {
  DEFAULT_FILTER_OPERATORS,
  FilterBar,
  matchesFilterTokens,
  SINGLE_FILTER_OPERATORS,
  type Filter,
  type FilterFieldDef,
} from "@/components/ui/filter-token-bar"
import { HeaderSearch } from "@/components/ui/header-search"
import { useHeaderTrail } from "@/components/ui/header-trail"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TablePagination } from "@/components/ui/table-pagination"
import { TIPO_LABEL } from "@/lib/catalogo"
import {
  copiarObjetivosDeAnio,
  reordenarObjetivoPuesto,
  type ObjetivoPuesto,
} from "@/lib/desempeno/objetivos-base"
import { useFilasQueCaben } from "@/lib/hooks/useFilasQueCaben"
import { notify } from "@/lib/notify"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { cn } from "@/lib/utils"
import { ApplySiblingsDialog, ObjectiveFormDialog, PrepareYearDialog } from "./objective-dialogs"
import { useObjectivesCatalog, type EstadoObjetivosPuesto } from "./use-objectives-catalog"

const PAGE_SIZE = 12
const HEAD = "whitespace-nowrap text-eyebrow uppercase"

const ESTADO_OPTIONS: { value: EstadoObjetivosPuesto; label: string }[] = [
  { value: "propios", label: "Propios del año" },
  { value: "heredados", label: "Heredados" },
  { value: "sin_objetivos", label: "Sin objetivos" },
]

/** Catálogo de objetivos SMART por puesto y año: tabla de puestos + vista integrada de edición dentro de cada puesto. */
export function ObjectivesCatalog() {
  const ctx = useObjectivesCatalog()
  const {
    canEdit,
    catalogo,
    loading,
    error,
    recargar,
    anio,
    setAnio,
    aniosDisponibles,
    registrarAnio,
    conteoPorAnio,
    departamentos,
    filas,
    setSelectedId,
    selectedPuesto,
    selectedTipo,
    resolucion,
    hermanos,
  } = ctx

  const [search, setSearch] = useState("")
  const [filters, setFilters] = useState<Filter[]>([])
  const [page, setPage] = useState(1)
  const [prepareOpen, setPrepareOpen] = useState(false)
  const [editingObjectiveId, setEditingObjectiveId] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [siblingsOpen, setSiblingsOpen] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [cloning, setCloning] = useState(false)

  const editingObjective = useMemo(
    () => (editingObjectiveId ? resolucion.filas.find(item => item.id === editingObjectiveId) ?? null : null),
    [editingObjectiveId, resolucion.filas],
  )

  const [tableCardRef, pageSize] = useFilasQueCaben(PAGE_SIZE)

  // Al abrir un puesto, se agrega al breadcrumb del header: "Objetivos / <Puesto>".
  useHeaderTrail(
    1,
    selectedPuesto ? [{ label: nombrePropio(selectedPuesto.name) }] : [],
    selectedPuesto ? () => setSelectedId(null) : undefined,
  )

  const aniosConDatos = useMemo(
    () => catalogo.anios.filter(y => (conteoPorAnio[y] ?? 0) > 0),
    [catalogo.anios, conteoPorAnio],
  )

  const yearField = useMemo<FilterFieldDef>(() => ({
    id: "anio",
    label: "Año",
    icon: <Calendar aria-hidden="true" />,
    operators: SINGLE_FILTER_OPERATORS,
    options: aniosDisponibles.map(y => ({ value: String(y), label: String(y) })),
  }), [aniosDisponibles])

  const listFilterFields = useMemo<FilterFieldDef[]>(() => [
    yearField,
    {
      id: "departamento",
      label: "Departamento",
      icon: <Building2 aria-hidden="true" />,
      operators: DEFAULT_FILTER_OPERATORS,
      options: departamentos.map(d => ({ value: d.id, label: nombrePropio(d.name) })),
    },
    {
      id: "estado",
      label: "Estado",
      icon: <Tag aria-hidden="true" />,
      operators: DEFAULT_FILTER_OPERATORS,
      options: ESTADO_OPTIONS,
    },
  ], [yearField, departamentos])

  const listFilterValues = useMemo<Filter[]>(() => [
    { id: "anio", field: "anio", operator: "is", values: [String(anio)], locked: true },
    ...filters,
  ], [anio, filters])

  const detailFilterValues = useMemo<Filter[]>(() => [
    { id: "anio", field: "anio", operator: "is", values: [String(anio)], locked: true },
  ], [anio])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return filas.filter(row => {
      const okTokens = matchesFilterTokens(filters, fieldId => {
        if (fieldId === "departamento") return row.puesto.department_id
        if (fieldId === "estado") return row.estado
        return null
      })
      if (!okTokens) return false
      if (!q) return true
      return (
        row.puesto.name.toLowerCase().includes(q)
        || row.puesto.department_name.toLowerCase().includes(q)
        || row.tipo.toLowerCase().includes(q)
      )
    })
  }, [filas, filters, search])

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const handleListFilterChange = (next: Filter[]) => {
    const yearToken = next.find(item => item.field === "anio")?.values[0]
    if (yearToken && Number(yearToken) !== anio) setAnio(Number(yearToken))
    setFilters(next.filter(item => item.field !== "anio"))
    setPage(1)
  }

  const handleDetailYearChange = (next: Filter[]) => {
    const yearToken = next.find(item => item.field === "anio")?.values[0]
    if (yearToken && Number(yearToken) !== anio) setAnio(Number(yearToken))
  }

  const handlePersonalizarAnio = async () => {
    if (!selectedPuesto || !resolucion.anioFuente || cloning) return
    setCloning(true)
    try {
      const copiados = await copiarObjetivosDeAnio(selectedPuesto.id, resolucion.anioFuente, anio)
      notify.success(`Copiados ${copiados} objetivos de ${resolucion.anioFuente} a ${anio}`)
    } catch (cause) {
      notify.error(describeSupabaseError(cause, "No se pudieron copiar los objetivos"))
    } finally {
      setCloning(false)
    }
  }

  const handleReorder = async (objetivo: ObjetivoPuesto, direccion: "arriba" | "abajo") => {
    if (!selectedPuesto || busyId) return
    setBusyId(objetivo.id)
    try {
      await reordenarObjetivoPuesto(selectedPuesto.id, anio, objetivo.id, direccion)
    } catch (cause) {
      notify.error(describeSupabaseError(cause, "No se pudo cambiar el orden"))
    } finally {
      setBusyId(null)
    }
  }

  if (error) {
    return (
      <ErrorState
        fullScreen={false}
        title="No se pudieron cargar los objetivos"
        description={error}
        primaryAction={{ label: "Reintentar", onClick: recargar }}
      />
    )
  }

  // Vista integrada dentro de un puesto
  if (selectedPuesto) {
    const propios = !resolucion.heredado && resolucion.filas.length > 0
    const heredado = resolucion.heredado && resolucion.anioFuente !== null
    const vacio = resolucion.filas.length === 0

    return (
      <>
        <h2 className="sr-only">{nombrePropio(selectedPuesto.name)}</h2>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <FilterBar
              hideAdd
              aria-label="Seleccionar año de objetivos"
              fields={[yearField]}
              value={detailFilterValues}
              onChange={handleDetailYearChange}
            />
            <Badge variant="outline">{nombrePropio(selectedPuesto.department_name)}</Badge>
            {selectedTipo && <Badge variant="secondary">{TIPO_LABEL[selectedTipo] ?? selectedTipo}</Badge>}
            {propios && <Badge variant="success">Propios {anio}</Badge>}
            {heredado && <Badge variant="warning">Heredados de {resolucion.anioFuente}</Badge>}
            {vacio && <Badge variant="outline">Sin objetivos</Badge>}
          </div>

          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              {heredado ? (
                <Button type="button" size="sm" loading={cloning} onClick={() => void handlePersonalizarAnio()}>
                  <Copy aria-hidden="true" />
                  Personalizar para {anio}
                </Button>
              ) : (
                <>
                  {propios && hermanos.length > 0 && (
                    <Button type="button" variant="outline" size="sm" onClick={() => setSiblingsOpen(true)}>
                      <Layers aria-hidden="true" />
                      Aplicar a niveles ({hermanos.length})
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setEditingObjectiveId(null)
                      setFormOpen(true)
                    }}
                  >
                    <Plus aria-hidden="true" />
                    Nuevo objetivo
                  </Button>
                </>
              )}
            </div>
          )}
        </div>

        {heredado && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-muted/50 px-4 py-3 text-body-sm text-muted-foreground">
            <p>
              Este puesto aún no tiene objetivos propios para <span className="font-medium text-foreground">{anio}</span>.
              Las evaluaciones de {anio} heredan automáticamente los de <span className="font-medium text-foreground">{resolucion.anioFuente}</span>.
            </p>
            {canEdit && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setEditingObjectiveId(null)
                  setFormOpen(true)
                }}
              >
                <Plus aria-hidden="true" />
                Empezar desde cero
              </Button>
            )}
          </div>
        )}

        {vacio ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-(--card-padding) py-12 text-center">
            <Target className="size-6 text-muted-foreground" aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-label-sm text-foreground">Sin objetivos configurados para {anio}</p>
              <p className="text-body-sm text-muted-foreground">
                Mientras no tenga objetivos propios, la evaluación usará el objetivo general de su tipo.
              </p>
            </div>
            {canEdit && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setEditingObjectiveId(null)
                  setFormOpen(true)
                }}
              >
                <Plus aria-hidden="true" />
                Agregar primer objetivo
              </Button>
            )}
          </div>
        ) : (
          <Card asChild className="divide-y divide-border overflow-hidden">
            <ol aria-label={`Objetivos de ${nombrePropio(selectedPuesto.name)} para ${anio}`}>
              {resolucion.filas.map((obj, index) => {
                const editable = canEdit && !heredado
                return (
                  <li
                    key={obj.id}
                    className="flex items-start gap-3 px-(--table-cell-padding-x) py-3"
                  >
                    <span
                      className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-label-sm tabular-nums text-muted-foreground"
                      aria-hidden="true"
                    >
                      {obj.numero}
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="break-words text-body-md text-foreground">{obj.descripcion}</p>
                      <p className="text-body-sm text-muted-foreground">
                        Meta: <span className="font-medium text-foreground">{obj.resultado}</span>
                      </p>
                    </div>
                    {editable && (
                      <div className="flex shrink-0 items-center gap-0.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="w-(--control-height-sm) px-0 text-muted-foreground"
                          disabled={index === 0 || Boolean(busyId)}
                          aria-label={`Subir objetivo ${obj.numero}`}
                          onClick={() => void handleReorder(obj, "arriba")}
                        >
                          <ArrowUp aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="w-(--control-height-sm) px-0 text-muted-foreground"
                          disabled={index === resolucion.filas.length - 1 || Boolean(busyId)}
                          aria-label={`Bajar objetivo ${obj.numero}`}
                          onClick={() => void handleReorder(obj, "abajo")}
                        >
                          <ArrowDown aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="w-(--control-height-sm) px-0 text-muted-foreground"
                          disabled={Boolean(busyId)}
                          aria-label={`Editar objetivo ${obj.numero}`}
                          onClick={() => {
                            setEditingObjectiveId(obj.id)
                            setFormOpen(true)
                          }}
                        >
                          <Pencil aria-hidden="true" />
                        </Button>
                      </div>
                    )}
                  </li>
                )
              })}
            </ol>
          </Card>
        )}

        <ObjectiveFormDialog
          open={formOpen}
          onClose={() => {
            setFormOpen(false)
            setEditingObjectiveId(null)
          }}
          positionId={selectedPuesto.id}
          puestoNombre={selectedPuesto.name}
          anio={anio}
          objetivo={editingObjective}
        />

        <ApplySiblingsDialog
          open={siblingsOpen}
          onClose={() => setSiblingsOpen(false)}
          puestoOrigen={selectedPuesto}
          hermanos={hermanos}
          anio={anio}
          cantidadObjetivos={resolucion.filas.length}
        />
      </>
    )
  }

  // Lista principal de puestos
  return (
    <>
      <HeaderSearch
        label="Buscar puesto o departamento"
        value={search}
        onValueChange={value => {
          setSearch(value)
          setPage(1)
        }}
        placeholder="Buscar puesto o departamento…"
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterBar
          aria-label="Filtrar objetivos por año, departamento y estado"
          fields={listFilterFields}
          value={listFilterValues}
          onChange={handleListFilterChange}
        />
        {canEdit && (
          <Button type="button" variant="outline" size="sm" onClick={() => setPrepareOpen(true)}>
            <CopyPlus aria-hidden="true" />
            Preparar año
          </Button>
        )}
      </div>

      {loading ? (
        <div className="space-y-2" role="status" aria-label="Cargando puestos y objetivos">
          <span className="sr-only">Cargando puestos y objetivos…</span>
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-(--control-height) w-full" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-(--card-padding) py-12 text-center">
          <Target className="size-6 text-muted-foreground" aria-hidden="true" />
          <p className="text-body-md text-muted-foreground">
            Sin puestos que coincidan con la búsqueda o los filtros.
          </p>
        </div>
      ) : (
        <Card ref={tableCardRef} className="overflow-hidden">
          <Table className="table-fixed">
            <caption className="sr-only">Objetivos SMART por puesto ({anio})</caption>
            <TableHeader className="bg-muted/50">
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col" className={HEAD}>Puesto</TableHead>
                <TableHead scope="col" className={cn(HEAD, "hidden w-56 sm:table-cell")}>Departamento</TableHead>
                <TableHead scope="col" className={cn(HEAD, "hidden w-36 md:table-cell")}>Tipo</TableHead>
                <TableHead scope="col" className={cn(HEAD, "w-44")}>Objetivos ({anio})</TableHead>
                <TableHead scope="col" className="w-10 px-2"><span className="sr-only">Abrir</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginated.map(row => {
                const puesto = nombrePropio(row.puesto.name)
                const depto = nombrePropio(row.puesto.department_name)
                return (
                  <TableRow
                    key={row.puesto.id}
                    onClick={() => setSelectedId(row.puesto.id)}
                    className="cursor-pointer"
                  >
                    <TableCell>
                      <span className="block truncate text-label-sm text-foreground">{puesto}</span>
                      <span className="block truncate text-body-sm text-muted-foreground sm:hidden">{depto}</span>
                    </TableCell>
                    <TableCell className="hidden truncate text-body-sm text-muted-foreground sm:table-cell">
                      {depto}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <Badge variant="secondary" size="sm">{TIPO_LABEL[row.tipo] ?? row.tipo}</Badge>
                    </TableCell>
                    <TableCell>
                      {row.estado === "propios" ? (
                        <Badge variant="success" size="sm">
                          {row.cantidad} {row.cantidad === 1 ? "objetivo" : "objetivos"}
                        </Badge>
                      ) : row.estado === "heredados" ? (
                        <Badge variant="warning" size="sm">
                          {row.cantidad} (de {row.anioFuente})
                        </Badge>
                      ) : (
                        <Badge variant="outline" size="sm">Sin objetivos</Badge>
                      )}
                    </TableCell>
                    <TableCell className="px-2 text-right text-muted-foreground">
                      <ChevronRight className="ml-auto size-4" aria-hidden="true" />
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          <TablePagination
            page={safePage}
            pageSize={pageSize}
            total={filtered.length}
            onPageChange={setPage}
            label="Paginación de puestos"
          />
        </Card>
      )}

      <PrepareYearDialog
        open={prepareOpen}
        onClose={() => setPrepareOpen(false)}
        aniosConDatos={aniosConDatos}
        conteoPorAnio={conteoPorAnio}
        anioSugerido={Math.max(new Date().getFullYear() + 1, ...aniosDisponibles)}
        onPrepared={registrarAnio}
      />
    </>
  )
}
