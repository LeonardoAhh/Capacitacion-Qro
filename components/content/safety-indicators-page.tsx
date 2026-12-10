"use client"
import { EmptyState } from "@/components/ui/empty-state"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useCallback, useEffect, useMemo, useState } from "react"
import { CalendarDays, ClipboardCheck, HeartPulse } from "lucide-react"
import { FilterBar, type Filter, type FilterFieldDef } from "@/components/ui/filter-token-bar"
import { SeriesLineChart, type LineSeries } from "@/components/ui/line-chart"
import { Skeleton } from "@/components/ui/skeleton"
import { SectionNavLayout, type SectionNavItem } from "@/components/ui/section-nav-layout"
import { CHART_TOOLTIP_CLASS, ExpandablePanel, PanelError, panelChartClass } from "@/components/dashboard-panel"
import { isFindingOverdue } from "@/components/content/safety-home/finding-constraints"
import { loadFindingSummaries, type FindingSummary } from "@/components/content/safety-home/findings-data"
import { RecorridosCalendarPanel } from "@/components/content/safety-home/recorridos-calendar-panel"
import { hoyISO } from "@/lib/fechas"
import { MESES } from "@/lib/plan-anual"
import { listarResumenCapturas, type CapturaResumen } from "@/lib/recorrido/bandeja"
import { cargarAccidentes, racha, type Accidente } from "@/lib/salud-ocupacional"
import { cargarMetas } from "@/lib/reclutamiento/parametros"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { cn } from "@/lib/utils"

const LINE_COLOR = "hsl(var(--chart-3))"
/** Ancho mínimo por departamento: con muchos, la gráfica hace scroll horizontal en vez de encimar nombres. */
const MIN_WIDTH_PER_DEPT = 72
const abrevDept = (departamento: string) => {
  const nombre = nombrePropio(departamento)
  return nombre.length <= 12 ? nombre : `${nombre.substring(0, 11)}…`
}
const formatInt = (value: number) => value.toLocaleString("es-MX")

/** Una línea por estado; usa los tokens semánticos de estado de la interfaz. */
const SERIES_HALLAZGOS = [
  { key: "abiertos", label: "Abiertos", color: "hsl(var(--info))" },
  { key: "seguimiento", label: "En seguimiento", color: "hsl(var(--warning))" },
  { key: "vencidos", label: "Vencidos", color: "hsl(var(--destructive))" },
  { key: "cerrados", label: "Cerrados", color: "hsl(var(--success))" },
] as const

type Seccion = "hallazgos" | "recorridos" | "accidentes"
const SECCIONES: readonly SectionNavItem<Seccion>[] = [
  { id: "hallazgos", label: "Hallazgos", icon: ClipboardCheck },
  { id: "recorridos", label: "Recorridos", icon: CalendarDays },
  { id: "accidentes", label: "Accidentes", icon: HeartPulse },
]

interface DepartamentoHallazgos {
  departamento: string
  abiertos: number
  seguimiento: number
  vencidos: number
  cerrados: number
}

const HALLAZGOS_CHART_SERIES: readonly LineSeries<DepartamentoHallazgos>[] = SERIES_HALLAZGOS.map(serie => ({
  id: serie.key,
  label: serie.label,
  color: serie.color,
  getValue: fila => fila[serie.key],
}))

/**
 * Hallazgos por departamento; primero los que tienen más vencidos y luego más abiertos.
 * Un hallazgo compartido cuenta en cada uno de sus departamentos.
 */
function porDepartamento(hallazgos: FindingSummary[]): DepartamentoHallazgos[] {
  const grupos = new Map<string, DepartamentoHallazgos>()
  for (const hallazgo of hallazgos) {
    const vencido = isFindingOverdue(hallazgo)
    for (const area of hallazgo.areas) {
      const fila = grupos.get(area) ?? { departamento: area, abiertos: 0, seguimiento: 0, vencidos: 0, cerrados: 0 }
      if (hallazgo.status === "Abierto") fila.abiertos++
      if (hallazgo.status === "En seguimiento") fila.seguimiento++
      if (hallazgo.status === "Cerrado") fila.cerrados++
      if (vencido) fila.vencidos++
      grupos.set(area, fila)
    }
  }
  return [...grupos.values()].sort((a, b) =>
    b.vencidos - a.vencidos || b.abiertos - a.abiertos || a.departamento.localeCompare(b.departamento, "es-MX"))
}

function DepartamentoTooltip({ fila }: { fila: DepartamentoHallazgos }) {
  return (
    <div className={CHART_TOOLTIP_CLASS}>
      <p className="mb-1.5 truncate text-label-sm text-foreground">{nombrePropio(fila.departamento)}</p>
      <ul className="space-y-1">
        {SERIES_HALLAZGOS.map(serie => (
          <li key={serie.key} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span className="size-2 shrink-0 rounded-sm" style={{ background: serie.color }} aria-hidden="true" />
              {serie.label}
            </span>
            <span className="text-foreground">{formatInt(fila[serie.key])}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function HallazgosPanel({ hallazgos }: { hallazgos: FindingSummary[] }) {
  const filas = useMemo(() => porDepartamento(hallazgos), [hallazgos])
  const total = (key: keyof Omit<DepartamentoHallazgos, "departamento">) => filas.reduce((sum, fila) => sum + fila[key], 0)
  const totalRegistrados = total("abiertos") + total("seguimiento") + total("cerrados")

  return (
    <ExpandablePanel variant="band" label="Hallazgos por departamento">
      {({ expanded }) => (
        <div className={cn(expanded && "flex min-h-0 flex-1 flex-col")}>
          {filas.length === 0 ? (
            <EmptyState ilustracion="casco" title="Sin hallazgos registrados." />
          ) : (
            <SeriesLineChart
              data={filas}
              series={HALLAZGOS_CHART_SERIES}
              getXLabel={fila => abrevDept(fila.departamento)}
              ariaLabel={`Hallazgos de ${filas.length} departamentos: ${total("abiertos")} abiertos, ${total("vencidos")} vencidos`}
              allowDecimals={false}
              minPointWidth={MIN_WIDTH_PER_DEPT}
              angledXLabels
              plotClassName={panelChartClass(expanded, "h-80")}
              className={cn(expanded && "flex-1")}
              header={{
                title: active => active ? nombrePropio(active.departamento) : "Total de hallazgos",
                value: active => {
                  const count = active ? active.abiertos + active.seguimiento + active.cerrados : totalRegistrados
                  return `${formatInt(count)} ${count === 1 ? "hallazgo" : "hallazgos"}`
                },
                caption: active => active
                  ? `${active.vencidos} ${active.vencidos === 1 ? "vencido" : "vencidos"} en este departamento`
                  : `${filas.length} ${filas.length === 1 ? "departamento" : "departamentos"} con registro`,
                trailing: active => (
                  <dl className="flex flex-wrap items-center divide-x divide-border">
                    {SERIES_HALLAZGOS.map(serie => (
                      <div key={serie.key} className="px-3 first:pl-0 last:pr-0">
                        <dt className="flex items-center gap-1.5 text-body-sm text-muted-foreground">
                          <span className="size-2 shrink-0 rounded-sm" style={{ background: serie.color }} aria-hidden="true" />
                          <span>{serie.label}</span>
                        </dt>
                        <dd className="mt-0.5 text-label-sm tabular-nums text-foreground">
                          {formatInt(active ? active[serie.key] : total(serie.key))}
                        </dd>
                      </div>
                    ))}
                  </dl>
                ),
              }}
              renderTooltip={fila => <DepartamentoTooltip fila={fila} />}
            />
          )}
        </div>
      )}
    </ExpandablePanel>
  )
}

interface PuntoMes { mes: string; nombre: string; accidentes: number }

const ACCIDENTES_SERIES: readonly LineSeries<PuntoMes>[] = [
  {
    id: "accidentes",
    label: "Accidentes",
    color: LINE_COLOR,
    getValue: punto => punto.accidentes,
    area: true,
    tip: true,
  },
]

function MesTooltip({ punto, meta }: { punto: PuntoMes; meta: number }) {
  return (
    <div className={CHART_TOOLTIP_CLASS}>
      <p className="mb-1 text-label-sm text-foreground">{punto.nombre}</p>
      <p className="text-muted-foreground">
        {punto.accidentes === 1 ? "1 accidente" : `${punto.accidentes} accidentes`} · meta {meta}
      </p>
    </div>
  )
}

function AccidentesPanel({ accidentes, meta }: { accidentes: Accidente[]; meta: number }) {
  const hoy = hoyISO()
  const anioActual = hoy.slice(0, 4)
  const anios = [...new Set([anioActual, ...accidentes.map(accidente => accidente.fecha.slice(0, 4))])].sort((a, b) => Number(b) - Number(a))
  const [anio, setAnio] = useState(anioActual)

  const puntos: PuntoMes[] = MESES.map((nombre, index) => {
    const mes = `${anio}-${String(index + 1).padStart(2, "0")}`
    return { mes, nombre, accidentes: accidentes.filter(accidente => accidente.fecha.startsWith(mes)).length }
  })
  const totalAnio = puntos.reduce((sum, punto) => sum + punto.accidentes, 0)
  // El mes en curso aún no cierra: desde ahí la línea va punteada.
  const mesEnCurso = puntos.findIndex(punto => punto.mes === hoyISO().slice(0, 7))
  const mesesSobreMeta = puntos.filter(punto => punto.accidentes > meta).length
  const rachaActual = racha(accidentes, hoy).actual

  const filterFields: FilterFieldDef[] = [
    {
      id: "anio",
      label: "Año",
      icon: <CalendarDays aria-hidden="true" />,
      operators: [],
      options: anios.map(y => ({ value: y, label: y })),
    },
  ]
  const filters: Filter[] = [
    { id: "anio", field: "anio", operator: "is", values: [anio], locked: true },
  ]

  return (
    <ExpandablePanel
      variant="band"
      label="Accidentes por mes"
      headerActions={
        <FilterBar
          hideAdd
          aria-label="Filtrar accidentes por año"
          fields={filterFields}
          value={filters}
          onChange={next => {
            const value = next.find(item => item.field === "anio")?.values[0]
            if (value && value !== anio) setAnio(value)
          }}
        />
      }
    >
      {({ expanded }) => (
        <div className={cn(expanded && "flex min-h-0 flex-1 flex-col")}>
          {/* Aun sin accidentes la gráfica se muestra: la línea en cero contra la meta también informa. */}
          <SeriesLineChart
            data={puntos}
            series={mesEnCurso < 0 ? ACCIDENTES_SERIES : ACCIDENTES_SERIES.map(s => ({ ...s, parcialDesde: mesEnCurso }))}
            getXLabel={punto => punto.nombre.slice(0, 3)}
            ariaLabel={`Accidentes por mes en ${anio}: ${totalAnio} en total, meta de ${meta} al mes`}
            allowDecimals={false}
            referenceLine={{ value: meta, label: `Meta ${meta}` }}
            plotClassName={panelChartClass(expanded, "h-72")}
            className={cn(expanded && "flex-1")}
            header={{
              title: active => active ? `${nombrePropio(active.nombre)} ${anio}` : `Accidentes en ${anio}`,
              value: active => {
                const count = active ? active.accidentes : totalAnio
                return `${formatInt(count)} ${count === 1 ? "accidente" : "accidentes"}`
              },
              caption: active => active
                ? active.accidentes > meta
                  ? `Sobre la meta mensual (${meta})`
                  : `Dentro de la meta mensual (${meta})`
                : `Meta máxima: ${meta} por mes`,
              trailing: (
                <dl className="flex items-center divide-x divide-border">
                  <div className="px-3.5 first:pl-0 last:pr-0">
                    <dt className="text-body-sm text-muted-foreground">Meses sobre meta</dt>
                    <dd className="mt-0.5 text-label-sm tabular-nums text-foreground">{mesesSobreMeta}</dd>
                  </div>
                  <div className="px-3.5 first:pl-0 last:pr-0">
                    <dt className="text-body-sm text-muted-foreground">Días sin accidentes</dt>
                    <dd className="mt-0.5 text-label-sm tabular-nums text-foreground">{formatInt(rachaActual)}</dd>
                  </div>
                </dl>
              ),
            }}
            renderTooltip={punto => <MesTooltip punto={punto} meta={meta} />}
          />
        </div>
      )}
    </ExpandablePanel>
  )
}

/** Indicadores de Seguridad e Higiene: hallazgos, calendario de recorridos y accidentes por mes. */
export function SafetyIndicatorsPage() {
  const [datos, setDatos] = useState<{ hallazgos: FindingSummary[]; capturas: CapturaResumen[]; accidentes: Accidente[]; meta: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [seccion, setSeccion] = useState<Seccion>("hallazgos")

  // Solo cambia el estado después del primer await; `cargar` marca antes la carga.
  const leer = useCallback(async () => {
    try {
      const [hallazgos, capturas, accidentes, metas] = await Promise.all([
        loadFindingSummaries(),
        listarResumenCapturas().catch(() => [] as CapturaResumen[]),
        cargarAccidentes(),
        cargarMetas(),
      ])
      setDatos({ hallazgos, capturas, accidentes, meta: metas.meta_incidentes_mes })
    } catch (caught) {
      setError(describeSupabaseError(caught, "No se pudieron cargar los indicadores"))
    }
  }, [])

  const cargar = useCallback(() => {
    setError(null)
    return leer()
  }, [leer])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- leer solo cambia el estado después de un await; el análisis no lo distingue.
  useEffect(() => { void leer() }, [leer])

  if (error) return <PanelError message={error} onRetry={() => void cargar()} />
  if (!datos) {
    return (
      <div role="status" aria-label="Cargando indicadores">
        <Skeleton className="h-96 rounded-xl" />
      </div>
    )
  }

  return (
    <SectionNavLayout label="Indicadores de seguridad" items={SECCIONES} value={seccion} onValueChange={setSeccion}>
      {seccion === "hallazgos"
        ? <HallazgosPanel hallazgos={datos.hallazgos} />
        : seccion === "recorridos"
          ? <RecorridosCalendarPanel hallazgos={datos.hallazgos} capturas={datos.capturas} />
          : <AccidentesPanel accidentes={datos.accidentes} meta={datos.meta} />}
    </SectionNavLayout>
  )
}
