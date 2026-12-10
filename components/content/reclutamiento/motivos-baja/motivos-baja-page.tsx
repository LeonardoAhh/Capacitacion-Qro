"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Calendar, CalendarDays, Tags } from "lucide-react"
import { ExpandablePanel, panelChartClass } from "@/components/dashboard-panel"
import { Card, CardContent } from "@/components/ui/card"
import { EmployeeCell } from "@/components/ui/employee-cell"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { FilterBar, DEFAULT_FILTER_OPERATORS, matchesFilterTokens, type Filter, type FilterFieldDef } from "@/components/ui/filter-token-bar"
import { SeriesLineChart, type LineSeries } from "@/components/ui/line-chart"
import { Progress } from "@/components/ui/progress"
import { SkeletonList } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TablePagination } from "@/components/ui/table-pagination"
import { TabsBar, TabsToolbarProvider } from "@/components/ui/tabs-toolbar"
import { formatFechaCorta, hoyISO } from "@/lib/fechas"
import { useFilasQueCaben } from "@/lib/hooks/useFilasQueCaben"
import { MESES } from "@/lib/plan-anual"
import {
  bajasPorMes, cargarBajasConMotivo, cargarMotivosBaja, distribucionPorTipo, SIN_CLASIFICAR, tipoDeBaja,
  type BajaConMotivo, type MotivoBaja,
} from "@/lib/reclutamiento/motivos-baja"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { cn } from "@/lib/utils"
import { recordado, recordar, useRecordado } from "@/lib/reclutamiento/memoria"

const SECCION = "flex items-baseline gap-2 text-eyebrow uppercase text-muted-foreground"
const PAGE_SIZE = 10

type PuntoMes = ReturnType<typeof bajasPorMes>[number]

const SERIES: readonly LineSeries<PuntoMes>[] = [
  { id: "bajas", label: "Bajas", color: "hsl(var(--chart-1))", getValue: p => p.total, area: true, tip: true },
  { id: "tendencia", label: "Tendencia", color: "hsl(var(--muted-foreground))", getValue: p => p.tendencia, curve: "linear", dashed: true, showDots: false, interactive: false },
]

const etiquetaMes = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1]?.slice(0, 3) ?? mes} ${mes.slice(2, 4)}`

/**
 * Motivos de baja (Reclutamiento), como /departure-reasons de rys: bajas por mes con su tendencia,
 * distribución por tipo y el motivo de cada baja. El motivo se elige al dar de baja en Plantilla;
 * el catálogo se mantiene en Catálogos.
 */
export function MotivosBajaPage() {
  const [datos, setDatos] = useState<{ bajas: BajaConMotivo[]; motivos: MotivoBaja[] } | null>(() => recordado("motivos-baja"))
  const [error, setError] = useState<string | null>(null)
  const [filtros, setFiltros] = useRecordado<Filter[]>("motivos-baja.filtros", [])
  const [page, setPage] = useRecordado("motivos-baja.page", 1)
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null)

  const cargar = useCallback(async () => {
    try {
      const [bajas, motivos] = await Promise.all([cargarBajasConMotivo(), cargarMotivosBaja()])
      setDatos(recordar("motivos-baja", { bajas, motivos }))
      setError(null)
    } catch (err) {
      setError(describeSupabaseError(err, "No se pudieron cargar las bajas"))
    }
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar solo cambia el estado después de un await; el análisis no lo distingue.
  useEffect(() => { void cargar() }, [cargar])

  const bajas = useMemo(() => datos?.bajas ?? [], [datos])
  const motivoDe = useMemo(() => new Map((datos?.motivos ?? []).map(m => [m.id, m.motivo])), [datos])

  const campos = useMemo<FilterFieldDef[]>(() => {
    const distintos = (valores: string[]) => [...new Set(valores)]
    return [
      { id: "anio", label: "Año", icon: <Calendar className="size-3.5" aria-hidden="true" />, operators: DEFAULT_FILTER_OPERATORS,
        options: distintos(bajas.map(b => b.fecha_baja.slice(0, 4))).sort().reverse().map(a => ({ value: a, label: a })) },
      { id: "mes", label: "Mes", icon: <CalendarDays className="size-3.5" aria-hidden="true" />, operators: DEFAULT_FILTER_OPERATORS,
        options: distintos(bajas.map(b => b.fecha_baja.slice(5, 7))).sort().map(m => ({ value: m, label: MESES[Number(m) - 1] ?? m })) },
      { id: "tipo", label: "Tipo de baja", icon: <Tags className="size-3.5" aria-hidden="true" />, operators: DEFAULT_FILTER_OPERATORS,
        options: distintos(bajas.map(tipoDeBaja)).sort((a, b) => a.localeCompare(b, "es")).map(t => ({ value: t, label: t })) },
    ]
  }, [bajas])

  // Como en rys: año y mes acotan todo; el tipo acota la gráfica y la lista, no la distribución.
  const delPeriodo = bajas.filter(b => matchesFilterTokens(filtros.filter(f => f.field !== "tipo"), campo =>
    campo === "anio" ? b.fecha_baja.slice(0, 4) : campo === "mes" ? b.fecha_baja.slice(5, 7) : null))
  const filtradas = delPeriodo.filter(b => matchesFilterTokens(filtros.filter(f => f.field === "tipo"), () => tipoDeBaja(b)))
    .sort((a, b) => b.fecha_baja.localeCompare(a.fecha_baja) || (b.numero ?? "").localeCompare(a.numero ?? "", "es", { numeric: true }))
  const meses = bajasPorMes(filtradas)
  // El mes en curso aún no cierra: su tramo va punteado.
  const mesEnCurso = meses.findIndex(p => p.mes === hoyISO().slice(0, 7))
  const tipos = distribucionPorTipo(delPeriodo)

  const [tablaRef, pageSize] = useFilasQueCaben(PAGE_SIZE)
  const totalPages = Math.max(1, Math.ceil(filtradas.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const visibles = filtradas.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  return (
    <TabsToolbarProvider value={toolbar}>
      <TabsBar slotRef={setToolbar}>
        <FilterBar fields={campos} value={filtros} onChange={next => { setFiltros(next); setPage(1) }} />
      </TabsBar>

      {error ? (
        <ErrorState fullScreen={false} title="No se pudieron cargar las bajas" description={error} primaryAction={{ label: "Reintentar", onClick: () => void cargar() }} />
      ) : !datos ? (
        <SkeletonList label="Cargando bajas" />
      ) : delPeriodo.length === 0 ? (
        <EmptyState ilustracion={bajas.length ? undefined : "carpeta"} title="Sin bajas" description={bajas.length ? "No hay bajas con esos filtros." : "Las bajas registradas en Plantilla aparecerán aquí."} />
      ) : (
        <div className="space-y-6 dense:space-y-4">
          <ExpandablePanel variant="band" label="Bajas por mes">
            {({ expanded }) => meses.length === 0 ? (
              <EmptyState>No hay bajas de ese tipo en el periodo.</EmptyState>
            ) : (
              <SeriesLineChart
                data={meses}
                series={mesEnCurso < 0 ? SERIES : SERIES.map(s => s.id === "bajas" ? { ...s, parcialDesde: mesEnCurso } : s)}
                getXLabel={p => etiquetaMes(p.mes)}
                ariaLabel={`Bajas por mes: ${filtradas.length} en ${meses.length} ${meses.length === 1 ? "mes" : "meses"}`}
                allowDecimals={false}
                minPointWidth={48}
                plotClassName={panelChartClass(expanded, "h-44 dense:h-40")}
                className={cn(expanded && "flex-1")}
              />
            )}
          </ExpandablePanel>

          <div className="grid items-start gap-6 dense:gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <section aria-labelledby="motivos-por-tipo" className="space-y-2">
              <h2 id="motivos-por-tipo" className={SECCION}>Por tipo de baja</h2>
              <Card>
                <CardContent className="space-y-4 pt-(--card-padding)">
                  {tipos.map(t => (
                    <div key={t.tipo} className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-3 text-body-sm">
                        <span className={cn("min-w-0 truncate", t.tipo === SIN_CLASIFICAR ? "text-muted-foreground" : "text-foreground")}>
                          {t.tipo} <span className="tabular-nums text-muted-foreground">· {t.total}</span>
                        </span>
                        <span className="tabular-nums text-foreground">{t.porcentaje}%</span>
                      </div>
                      <Progress value={t.porcentaje} aria-label={`${t.tipo}: ${t.total} bajas, ${t.porcentaje}%`} />
                    </div>
                  ))}
                </CardContent>
              </Card>
            </section>

            <section aria-labelledby="motivos-lista" className="min-w-0 space-y-2">
              <h2 id="motivos-lista" className={SECCION}>Motivos <span className="tabular-nums">{filtradas.length}</span></h2>
              {filtradas.length === 0 ? <EmptyState>No hay bajas de ese tipo en el periodo.</EmptyState> : (
                <Card ref={tablaRef} className="min-w-0 overflow-hidden">
                  <Table className="table-fixed">
                    <caption className="sr-only">Motivo de cada baja</caption>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead scope="col">Empleado</TableHead>
                        <TableHead scope="col" className="hidden w-36 md:table-cell">Tipo</TableHead>
                        <TableHead scope="col">Motivo</TableHead>
                        <TableHead scope="col" className="hidden w-28 sm:table-cell">Baja</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visibles.map(b => {
                        const motivo = b.motivo_baja_id ? motivoDe.get(b.motivo_baja_id) : null
                        return (
                          <TableRow key={b.id} marca={JSON.stringify(b)}>
                            <TableCell><EmployeeCell numero={b.numero} nombre={b.nombre} hidden={[{ text: tipoDeBaja(b), from: "md" }]} /></TableCell>
                            <TableCell className="hidden truncate text-body-sm text-muted-foreground md:table-cell">{tipoDeBaja(b)}</TableCell>
                            <TableCell>
                              <span className={cn("block truncate text-body-sm", motivo ? "text-foreground" : "text-muted-foreground")}>{motivo ?? SIN_CLASIFICAR}</span>
                              {b.motivo && <span className="block truncate text-body-sm text-muted-foreground">{b.motivo}</span>}
                            </TableCell>
                            <TableCell className="hidden text-body-sm tabular-nums sm:table-cell">{formatFechaCorta(b.fecha_baja)}</TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                  <TablePagination page={currentPage} pageSize={pageSize} total={filtradas.length} onPageChange={setPage} label="Paginación de motivos de baja" />
                </Card>
              )}
            </section>
          </div>
        </div>
      )}
    </TabsToolbarProvider>
  )
}
