"use client"
import { EmptyState } from "@/components/ui/empty-state"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useContextoAsistente } from "@/lib/asistente/contexto-pantalla"
import { useMemo, useState } from "react"
import { BadgeCheck, BadgeAlert, CircleDot, Clock, Clock3, Ellipsis, FileText, MapPin, PenLine } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Card, CardHeader } from "@/components/ui/card"
import { EmployeeCell } from "@/components/ui/employee-cell"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { HeaderSearch } from "@/components/ui/header-search"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { SummaryStrip } from "@/components/ui/summary-strip"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { DEFAULT_FILTER_OPERATORS, FilterBar, matchesFilterTokens, type Filter, type FilterFieldDef } from "@/components/ui/filter-token-bar"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableSortButton, tableAriaSort, type TableSortDirection } from "@/components/ui/table"
import { TablePagination } from "@/components/ui/table-pagination"
import { useFilasQueCaben } from "@/lib/hooks/useFilasQueCaben"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useProfile, useRole, useUser } from "@/lib/hooks"
import { estaFirmada, guardarFirmas, useFirmasDe, type FirmasPorRol } from "@/lib/desempeno/firmas"
import { notify, notifyError } from "@/lib/notify"
import { FirmarDialog } from "@/components/content/desempeno/firmar-dialog"
import { useCumplimientoDesempeno, type EmpleadoCumplimiento } from "@/lib/hooks/useCumplimientoDesempeno"
import { TURNOS, type PeriodoModo } from "@/lib/catalogo"
import { periodoAEvaluar } from "@/lib/desempeno/periodo-empleado"
import { useRecepcionFisicos } from "@/lib/hooks/useRecepcionFisicos"
import { DESEMPENO } from "@/lib/desempeno/presentation"
import { getVentanaEntrega } from "@/lib/desempeno/ventana-entrega"
import { cn } from "@/lib/utils"

/** Estado para filtrar: guardada y manual cuentan como entregada. */
type EstadoFiltro = "pendiente" | "entregada" | "no_aplica"
const estadoFiltro = (employee: EmpleadoCumplimiento): EstadoFiltro =>
  employee.estatus === "auto" || employee.estatus === "manual" ? "entregada" : employee.estatus

const CAMPO_ESTADO: FilterFieldDef = {
  id: "estado",
  label: "Estado",
  icon: <CircleDot aria-hidden="true" />,
  operators: DEFAULT_FILTER_OPERATORS,
  options: [
    { value: "entregada", label: "Evaluados" },
    { value: "pendiente", label: "Pendientes" },
    { value: "no_aplica", label: "No aplica" },
  ],
}

const CAMPO_TURNO: FilterFieldDef = {
  id: "turno",
  label: "Turno",
  icon: <Clock aria-hidden="true" />,
  operators: DEFAULT_FILTER_OPERATORS,
  options: TURNOS.map(turno => ({ value: turno, label: turno })),
}

/** Valor de cada filtro en una persona. */
const valorFiltro = (employee: EmpleadoCumplimiento, field: string) =>
  field === "estado" ? estadoFiltro(employee) : field === "area" ? employee.area : field === "turno" ? employee.turno : null

const PAGE_SIZE = 10
/** Orden "asc" del estado: pendientes, entregas manuales, guardadas y al final las que no aplican. */
const PRIORIDAD: Record<EmpleadoCumplimiento["estatus"], number> = { pendiente: 0, manual: 1, auto: 2, no_aplica: 3 }

const MODES: PeriodoModo[] = ["semestrales", "mensuales"]

const STATUSES = {
  auto: { icon: BadgeCheck, label: "Evaluación guardada", variant: "success" },
  manual: { icon: FileText, label: "Entrega manual", variant: "info" },
  pendiente: { icon: Clock3, label: "Pendiente", variant: "warning" },
  no_aplica: { icon: Clock3, label: "No aplica", variant: "secondary" },
} as const

const dateFormatter = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric" })

type OnManual = (numero: string, checked: boolean, fechaIngreso: string | null) => void
type OnPhysical = (numero: string, checked: boolean) => void

function EmployeeStatus({ employee }: { employee: EmpleadoCumplimiento }) {
  const status = STATUSES[employee.estatus]
  return (
    <Badge variant={status.variant} size="sm" icon={status.icon}>{status.label}</Badge>
  )
}

/** Firma en pantalla de la evaluación: la de RH o la de evaluador y evaluado. */
const textoFirma = (firmas: FirmasPorRol) => firmas.rh ? "Firmada por RH" : estaFirmada(firmas) ? "Firmada" : ""

/**
 * Detalle debajo del estado. Quien edita ve firma y físico en el menú ⋯ de la fila; en solo lectura
 * no hay menú y van aquí. La calificación va en su columna.
 */
function statusDetail(employee: EmpleadoCumplimiento, firmas: FirmasPorRol, isReadOnly: boolean): string {
  if (employee.estatus === "no_aplica" && employee.motivoNoAplica) return "No elegible para este semestre"
  if (employee.estatus !== "auto" || !isReadOnly) return ""
  return [
    textoFirma(firmas),
    `Físico ${employee.fisicoEntregado ? "recibido" : "pendiente"}`,
  ].filter(Boolean).join(" · ")
}

/**
 * Menú de acciones de la fila: firma de RH (cuando evaluador y evaluado ya firmaron en pantalla),
 * físico recibido (con evaluación) o entrega manual, que pide confirmar en el mismo menú.
 */
function AccionesEmpleado({ employee, saving, firma, puedeFirmar, onFirmar, onManual, onPhysical }: {
  employee: EmpleadoCumplimiento; saving: boolean; firma: string; puedeFirmar: boolean; onFirmar: () => void
  onManual: OnManual; onPhysical: OnPhysical
}) {
  const [confirmarManual, setConfirmarManual] = useState(false)
  const aplica = employee.estatus !== "no_aplica"
  if (!aplica && !puedeFirmar) return null
  const manual = employee.estatus === "manual"
  return (
    <DropdownMenu onOpenChange={open => { if (!open) setConfirmarManual(false) }}>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon" disabled={saving} aria-label={`Acciones para ${nombrePropio(employee.nombre)}`}>
          <Ellipsis aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {firma && <DropdownMenuLabel className="flex items-center gap-2 text-body-sm text-muted-foreground"><PenLine aria-hidden="true" className="size-3.5" />{firma}</DropdownMenuLabel>}
        {firma && !puedeFirmar && aplica && <DropdownMenuSeparator />}
        {puedeFirmar && <DropdownMenuItem onSelect={onFirmar}><PenLine aria-hidden="true" />Firmar como RH</DropdownMenuItem>}
        {puedeFirmar && aplica && <DropdownMenuSeparator />}
        {employee.estatus === "auto" ? (
          <DropdownMenuCheckboxItem checked={employee.fisicoEntregado} onCheckedChange={checked => onPhysical(employee.numero, checked)}>
            Formato físico recibido
          </DropdownMenuCheckboxItem>
        ) : aplica && (confirmarManual ? (
          <DropdownMenuItem onSelect={() => onManual(employee.numero, !manual, employee.fechaIngreso)}>
            {manual ? "Confirmar: quitar entrega manual" : "Confirmar entrega manual"}
          </DropdownMenuItem>
        ) : (
          // Primer clic: no cierra el menú y cambia la opción por su confirmación.
          <DropdownMenuCheckboxItem checked={manual} onSelect={event => { event.preventDefault(); setConfirmarManual(true) }}>
            Entrega manual
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * Cumplimiento: barra lateral interna con modalidad, búsqueda, estado y
 * departamentos (en móvil, controles apilados); a la derecha el periodo, el
 * resumen y las personas del departamento elegido.
 */
export default function DesempenoCumplimientoContent() {
  const { isReadOnly } = useRole()
  const [mode, setMode] = useState<PeriodoModo>("semestrales")
  const recepcion = useRecepcionFisicos()
  // Sin fechas de recepción aún no se sabe qué semestre toca: el hook espera con periodo vacío.
  const periodo = recepcion ? periodoAEvaluar(mode, recepcion) : ""
  const { loading, saving, error, deptGroups, resumen, marcarEntrega, marcarFisico } = useCumplimientoDesempeno(periodo)
  const [search, setSearch] = useState("")
  const [filters, setFilters] = useState<Filter[]>([])
  const [departamento, setDepartamento] = useState<string | null>(null)
  const delivery = mode === "semestrales" && recepcion ? getVentanaEntrega(periodo, recepcion) : null

  const visibleGroups = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("es-MX")
    return deptGroups.map((group) => ({
      ...group,
      empleados: group.empleados.filter((employee) => {
        const matchesQuery = !query || [employee.nombre, employee.numero, employee.puesto, employee.area]
          .some((value) => value?.toLocaleLowerCase("es-MX").includes(query))
        return matchesQuery && matchesFilterTokens(filters, (field) => valorFiltro(employee, field))
      }),
    })).filter((group) => group.empleados.length > 0)
  }, [deptGroups, search, filters])

  // Áreas de las personas del periodo (las de todo el catálogo dejarían opciones sin nadie).
  const filterFields = useMemo<FilterFieldDef[]>(() => {
    const areas = [...new Set(deptGroups.flatMap(group => group.empleados.flatMap(e => e.area ? [e.area] : [])))]
      .sort((a, b) => a.localeCompare(b, "es"))
    return [CAMPO_ESTADO, {
      id: "area",
      label: "Área",
      icon: <MapPin aria-hidden="true" />,
      operators: DEFAULT_FILTER_OPERATORS,
      options: areas.map(area => ({ value: area, label: nombrePropio(area) })),
    }, CAMPO_TURNO]
  }, [deptGroups])

  // Departamento elegido; si los filtros lo dejan vacío, el primero con resultados.
  const active = visibleGroups.find((group) => group.departamento === departamento) ?? visibleGroups[0] ?? null
  useContextoAsistente("cumplimiento", {
    "Periodo de evaluaciones": periodo || null,
    "Modalidad de evaluaciones": mode === "semestrales" ? "Semestrales" : "Nuevo ingreso",
    "Departamento seleccionado": active?.departamento ?? null,
  })
  const filtersActive = Boolean(search.trim() || filters.length > 0)

  // Orden por estado y paginación; cada departamento, modalidad o filtro vuelve a la primera página.
  const [orden, setOrden] = useState<TableSortDirection>(null)
  const [page, setPage] = useState(1)
  const [tablaRef, pageSize] = useFilasQueCaben(PAGE_SIZE)
  const claveVista = `${mode}|${active?.departamento ?? ""}|${search}|${JSON.stringify(filters)}`
  const [vistaPrevia, setVistaPrevia] = useState(claveVista)
  if (vistaPrevia !== claveVista) { setVistaPrevia(claveVista); setPage(1) }
  const empleados = active
    ? orden ? [...active.empleados].sort((a, b) => (PRIORIDAD[a.estatus] - PRIORIDAD[b.estatus]) * (orden === "asc" ? 1 : -1)) : active.empleados
    : []
  const totalPages = Math.max(1, Math.ceil(empleados.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const filas = empleados.slice((safePage - 1) * pageSize, safePage * pageSize)
  const cambiarOrden = () => { setOrden(actual => actual === null ? "asc" : actual === "asc" ? "desc" : null); setPage(1) }
  const onManual: OnManual = (numero, checked, fechaIngreso) => void marcarEntrega(numero, checked, { fechaIngreso })
  const onPhysical: OnPhysical = (numero, checked) => void marcarFisico(numero, checked)

  // Firmas en pantalla de las filas a la vista: con evaluador y evaluado, RH puede firmar aquí.
  const { firmas, recargar: recargarFirmas } = useFirmasDe(filas.flatMap(employee => employee.evaluacionId ? [employee.evaluacionId] : []))
  const firmasDe = (employee: EmpleadoCumplimiento): FirmasPorRol => (employee.evaluacionId && firmas.get(employee.evaluacionId)) || {}
  const [firmarRh, setFirmarRh] = useState<EmpleadoCumplimiento | null>(null)
  const { user } = useUser()
  const { profile } = useProfile(user?.id)
  const nombreRh = profile?.displayName || profile?.firstName || "Recursos Humanos"

  return (
    <div className="min-w-0 space-y-6 dense:space-y-4">

      <div className="grid items-start gap-6 dense:gap-4 lg:grid-cols-[16rem_minmax(0,1fr)] xl:grid-cols-[16rem_16rem_minmax(0,1fr)]">
        <Card asChild className="flex min-w-0 flex-col gap-3 p-(--card-padding) md:max-lg:flex-row md:max-lg:items-center xl:order-2 lg:sticky lg:top-0 lg:max-h-[calc(100dvh-var(--workspace-header-height)-2*var(--workspace-inset))]">
        <aside>
          <Tabs value={mode} onValueChange={(value) => setMode(value as PeriodoModo)} className="md:max-lg:w-56 md:max-lg:shrink-0">
            <TabsList aria-label="Modalidad de evaluación" className="grid w-full grid-cols-2">
              {MODES.map((value) => (
                <TabsTrigger key={value} value={value} disabled={saving} className="px-2">
                  {DESEMPENO.modes[value]}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          {/* La búsqueda va en el header (lupa). */}
          <HeaderSearch value={search} onValueChange={setSearch} label="Buscar por nombre, número, puesto o área" placeholder="Buscar persona…" />
          {/* Teléfono y tablet: filtros y departamento en una fila (en tablet, junto a la modalidad); en escritorio la lista va abajo. */}
          <div className="flex min-w-0 items-center gap-2 md:max-lg:flex-1 lg:block">
            <FilterBar fields={filterFields} value={filters} onChange={setFilters} aria-label="Filtros de cumplimiento" />
            {active && (
              <Select value={active.departamento} onValueChange={setDepartamento}>
                <SelectTrigger aria-label="Departamento" size="sm" className="min-w-0 flex-1 lg:hidden"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {visibleGroups.map((group) => <SelectItem key={group.departamento} value={group.departamento}>{group.departamento} · {group.porcentajeEntregadas}%</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </div>
          <nav aria-label="Departamentos" className="hidden min-h-0 flex-1 overflow-y-auto lg:block">
            {loading ? (
              <div className="space-y-1" aria-hidden="true">
                {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-(--control-height-sm) w-full" />)}
              </div>
            ) : (
              <ul className="space-y-0.5">
                {visibleGroups.map((group) => {
                  const current = group.departamento === active?.departamento
                  return (
                    <li key={group.departamento}>
                      <button type="button" aria-current={current || undefined} onClick={() => setDepartamento(group.departamento)}
                        className={cn("flex min-h-(--control-height-sm) w-full items-center gap-2 rounded-md px-2 text-left text-body-md transition-colors",
                          current ? "bg-muted text-label-sm text-foreground" : "text-muted-foreground hover:bg-row-hover hover:text-foreground")}>
                        <span className="min-w-0 flex-1 truncate">{nombrePropio(group.departamento)}</span>
                        <span className="shrink-0 text-body-sm text-muted-foreground">{group.porcentajeEntregadas}%</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </nav>
        </aside>
        </Card>

        {/* Desde xl la columna se disuelve en la cuadrícula: resumen, departamentos y tabla, en ese orden. */}
        <div className="min-w-0 space-y-4 dense:space-y-3 xl:contents">
          <SummaryStrip loading={loading} verticalXl header={<>
            <p className="text-label-sm text-foreground">{periodo}</p>
            <p className="text-body-sm text-muted-foreground">
              {delivery ? `${delivery.estado} · ${dateFormatter.format(delivery.inicio)} – ${dateFormatter.format(delivery.fin)}` : "Periodo asignado automáticamente"}
            </p>
          </>} items={[
            { label: "Personas", value: resumen.total, detail: "En este periodo" },
            { label: "Evaluados", value: resumen.entregadas, detail: `${resumen.porcentajeEntregadas}% del total` },
            { label: "Pendientes", value: resumen.total - resumen.entregadas, detail: "Sin evaluación o entrega" },
            { label: "Físicos recibidos", value: resumen.fisicos, detail: `${resumen.porcentaje}% del total` },
          ]} />

          <div className="min-w-0 space-y-4 dense:space-y-3 xl:order-3">
          {error && <Alert variant="destructive"><BadgeAlert aria-hidden="true" className="size-4" /><AlertDescription>{error}</AlertDescription></Alert>}

          {loading ? (
            <div className="space-y-2" aria-label="Cargando personas">
              {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-(--control-height) w-full" />)}
            </div>
          ) : !active ? (
            <EmptyState>
              {filtersActive ? "No hay personas que coincidan con los filtros." : "No hay personas para este periodo."}
            </EmptyState>
          ) : (
            <Card ref={tablaRef} className="@container overflow-hidden">
              {/* Avance del departamento elegido. */}
              <CardHeader divided className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <p className="min-w-0 flex-1 text-body-sm text-muted-foreground">
                  {active.entregadas} de {active.total} evaluados · {active.fisicos} físicos recibidos
                </p>
                <span className="flex shrink-0 items-center gap-2">
                  <Progress value={active.porcentajeEntregadas} className="w-24 sm:w-32" aria-hidden="true" />
                  <span className="w-10 text-right text-label-sm text-foreground">{active.porcentajeEntregadas}%</span>
                </span>
              </CardHeader>
              <Table className="table-fixed">
                <caption className="sr-only">Cumplimiento de {nombrePropio(active.departamento)}</caption>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Empleado</TableHead>
                    <TableHead scope="col" className="hidden w-56 @3xl:table-cell">Puesto</TableHead>
                    <TableHead scope="col" className="hidden w-36 @4xl:table-cell">Ingreso</TableHead>
                    <TableHead scope="col" className="hidden w-52 @lg:table-cell" aria-sort={tableAriaSort(orden)}>
                      <TableSortButton direction={orden} onClick={cambiarOrden}
                        title={orden === null ? "Pendientes primero" : orden === "asc" ? "Evaluados primero" : "Quitar orden"}>
                        Estado
                      </TableSortButton>
                    </TableHead>
                    <TableHead scope="col" className="hidden w-36 text-right @2xl:table-cell">Calificación</TableHead>
                    {!isReadOnly && <TableHead scope="col" className="w-14 px-1"><span className="sr-only">Acciones</span></TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filas.map((employee) => {
                    const firmasFila = firmasDe(employee)
                    const detail = statusDetail(employee, firmasFila, isReadOnly)
                    return (
                      <TableRow key={`${periodo}:${employee.id}`}>
                        <TableCell>
                          <EmployeeCell numero={employee.numero} nombre={employee.nombre} hidden={[
                            { text: employee.puesto, from: "@3xl" },
                            { text: employee.origen === "nuevo_ingreso" ? "Nuevo ingreso" : "Indeterminado", from: "@4xl" },
                          ]} />
                          <span className="mt-1 block @lg:hidden"><EmployeeStatus employee={employee} /></span>
                        </TableCell>
                        <TableCell className="hidden @3xl:table-cell">
                          <span className="block truncate text-body-sm text-muted-foreground">{nombrePropio(employee.puesto) || "—"}</span>
                        </TableCell>
                        <TableCell className="hidden @4xl:table-cell">
                          {employee.origen === "nuevo_ingreso"
                            ? <Badge variant="info" size="sm">Nuevo ingreso</Badge>
                            : <span className="text-body-sm text-muted-foreground">Indeterminado</span>}
                        </TableCell>
                        <TableCell className="hidden @lg:table-cell">
                          <EmployeeStatus employee={employee} />
                          {(detail || employee.calificacionFinal != null) && (
                            <span className="mt-0.5 block truncate text-body-sm text-muted-foreground">
                              {/* Sin espacio para la columna Calificación, el % sigue aquí. */}
                              {employee.calificacionFinal != null && <span className="@2xl:hidden">{employee.calificacionFinal}%{detail && " · "}</span>}
                              {detail}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="hidden text-right @2xl:table-cell">
                          {employee.calificacionFinal != null ? `${employee.calificacionFinal}%` : <span className="text-muted-foreground">-</span>}
                        </TableCell>
                        {!isReadOnly && (
                          <TableCell className="px-1 py-0 text-center">
                            <AccionesEmpleado employee={employee} saving={saving} firma={textoFirma(firmasFila)} puedeFirmar={estaFirmada(firmasFila) && !firmasFila.rh}
                              onFirmar={() => setFirmarRh(employee)} onManual={onManual} onPhysical={onPhysical} />
                          </TableCell>
                        )}
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
              <TablePagination page={safePage} pageSize={pageSize} total={empleados.length} onPageChange={setPage} label="Paginación de personas" />
            </Card>
          )}
          </div>
        </div>
      </div>

      {firmarRh?.evaluacionId && (
        <FirmarDialog open onClose={() => setFirmarRh(null)}
          resumen={{ nombre: firmarRh.nombre, numero: firmarRh.numero, puesto: firmarRh.puesto, periodo, calificacion: firmarRh.calificacionFinal, evaluador: firmarRh.evaluadorNombre }}
          firmantes={[{ rol: "rh", nombre: nombreRh, indicacion: "Revisa la evaluación y firma como Recursos Humanos. Cuenta como físico recibido." }]}
          confirmLabel="Firmar y recibir"
          onFirmar={async nuevas => {
            try {
              await guardarFirmas(firmarRh.evaluacionId!, nuevas)
            } catch (cause) {
              notifyError("No se pudo guardar la firma", cause)
              return false
            }
            recargarFirmas()
            // La firma de RH cuenta como formato recibido; el interruptor Físico sigue para las impresas.
            if (!firmarRh.fisicoEntregado) await marcarFisico(firmarRh.numero, true)
            else notify.success("Firmada por Recursos Humanos")
            return true
          }} />
      )}
    </div>
  )
}
