"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { CalendarDays, CalendarRange, ShieldCheck } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { FilterBar, type Filter, type FilterFieldDef } from "@/components/ui/filter-token-bar"
import { Skeleton } from "@/components/ui/skeleton"
import { DeptPctLineChart } from "@/components/dept-pct-line-chart"
import { CHART_TOOLTIP_CLASS, ExpandablePanel, PanelEmpty, PanelError } from "@/components/dashboard-panel"
import {
  useRgCumplimiento, QUARTERS, META_RG as META,
  colorPctRg as colorPct, type DeptDataRg as DeptData, type QuarterId,
} from "@/lib/hooks/useRgCumplimiento"
import { cn } from "@/lib/utils"

const formatInt = (value: number) => value.toLocaleString("es-MX")

function CustomTooltip({ datum: d }: { datum: DeptData }) {
  const cumple = d.pct >= META
  return (
    <div className={CHART_TOOLTIP_CLASS}>
      <p className="mb-1.5 truncate text-label-sm text-foreground">{nombrePropio(d.departamento)}</p>
      <div className="space-y-1 text-muted-foreground">
        <div className="flex items-center justify-between gap-4">
          <span>Entregados</span>
          <span className="font-semibold text-chart-1-deep">{formatInt(d.entregados)}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span>Total</span>
          <span className="font-medium text-foreground">{formatInt(d.total)}</span>
        </div>
        <div className="mt-1 flex items-center justify-between gap-4 border-t pt-1">
          <span>Cumplimiento</span>
          <span className={cn("font-semibold", cumple ? "text-chart-1-deep" : "text-destructive")}>{d.pct}%</span>
        </div>
        <p className={cn("pt-0.5", cumple ? "text-chart-1-deep" : "text-destructive")}>
          {cumple ? `Cumple meta (≥ ${META}%)` : `Bajo meta (< ${META}%)`}
        </p>
      </div>
    </div>
  )
}

function SkeletonContent() {
  return (
    <div role="status" aria-label="Cargando RG-REC-048" className="space-y-3">
      <span className="sr-only">Cargando cumplimiento de RG-REC-048…</span>
      {[78, 55, 90, 42, 68].map((w, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="h-3.5 w-20 shrink-0" />
          <Skeleton className="h-5 rounded-sm" style={{ width: `${w}%` }} />
        </div>
      ))}
    </div>
  )
}

export default function RgCumplimientoChart() {
  const {
    loading, error, quarter, setQuarter, año, setAño,
    chartData, totalGeneral, entregadosGeneral, pctGeneral,
    añosDisponibles, cargar,
  } = useRgCumplimiento()

  const añosOrdenados = [...añosDisponibles].sort((a, b) => Number(b) - Number(a))
  const quarterLabel = QUARTERS.find(q => q.id === quarter)?.label ?? quarter

  const filterFields: FilterFieldDef[] = [
    {
      id: "trimestre",
      label: "Trimestre",
      icon: <CalendarRange aria-hidden="true" />,
      operators: [],
      options: QUARTERS.map(q => ({ value: q.id, label: q.label })),
    },
    {
      id: "anio",
      label: "Año",
      icon: <CalendarDays aria-hidden="true" />,
      operators: [],
      options: añosOrdenados.map(y => ({ value: y, label: y })),
    },
  ]

  const filters: Filter[] = [
    { id: "trimestre", field: "trimestre", operator: "is", values: [quarter], locked: true },
    { id: "anio", field: "anio", operator: "is", values: [año], locked: true },
  ]

  return (
    <ExpandablePanel hideTitle
      variant="band"
      label="RG-REC-048"
      headerActions={
        <FilterBar
          hideAdd
          aria-label="Filtrar RG-REC-048 por trimestre y año"
          fields={filterFields}
          value={filters}
          onChange={next => {
            const nextQuarter = next.find(item => item.field === "trimestre")?.values[0] as QuarterId | undefined
            if (nextQuarter && nextQuarter !== quarter) setQuarter(nextQuarter)
            const nextYear = next.find(item => item.field === "anio")?.values[0]
            if (nextYear && nextYear !== año) setAño(nextYear)
          }}
        />
      }
    >
      {({ expanded, titleSlot }) => (
        <div className={cn(expanded && "flex min-h-0 flex-1 flex-col")}>
          {loading ? (
            <SkeletonContent />
          ) : error ? (
            <PanelError message={error} onRetry={() => void cargar()} />
          ) : totalGeneral === 0 ? (
            <PanelEmpty
              icon={<ShieldCheck className="size-6 text-muted-foreground" aria-hidden="true" />}
              title="Sin registros en este trimestre."
            />
          ) : (
            <DeptPctLineChart
              data={chartData}
              meta={META}
              ticks={[0, 25, 50, 70, 100]}
              colorOf={colorPct}
              metaLabel
              header={{
                // Título y cifra en la franja gris; el detalle se queda en la tarjeta.
                inline: true,
                container: titleSlot,
                title: active => active ? nombrePropio(active.departamento) : `Formatos entregados · ${quarterLabel} ${año}`,
                value: active => {
                  const pct = active ? active.pct : pctGeneral
                  return (
                    <span className="inline-flex flex-wrap items-center gap-2.5">
                      <span>{pct}%</span>
                      <Badge variant={pct >= META ? "success" : "destructive"} size="sm">
                        {pct >= META ? "Cumple" : "Bajo meta"} · {META}%
                      </Badge>
                    </span>
                  )
                },
                caption: active => {
                  const entregados = active ? active.entregados : entregadosGeneral
                  const total = active ? active.total : totalGeneral
                  return `${formatInt(entregados)} de ${formatInt(total)} formatos entregados`
                },
                trailing: active => {
                  const entregados = active ? active.entregados : entregadosGeneral
                  const total = active ? active.total : totalGeneral
                  const pendientes = Math.max(0, total - entregados)
                  const rows = [
                    { label: "Entregados", value: entregados, color: "hsl(var(--success))" },
                    { label: "Pendientes", value: pendientes, color: "hsl(var(--destructive))" },
                  ]
                  return (
                    <dl className="flex items-center divide-x divide-border">
                      {rows.map(row => (
                        <div key={row.label} className="px-3.5 first:pl-0 last:pr-0">
                          <dt className="flex items-center gap-1.5 text-body-sm text-muted-foreground">
                            <span className="size-2 shrink-0 rounded-sm" style={{ background: row.color }} aria-hidden="true" />
                            <span>{row.label}</span>
                          </dt>
                          <dd className="mt-0.5 text-label-sm tabular-nums text-foreground">{formatInt(row.value)}</dd>
                        </div>
                      ))}
                    </dl>
                  )
                },
              }}
              renderTooltip={datum => <CustomTooltip datum={datum} />}
              ariaLabel={`Cumplimiento RG-REC-048: ${pctGeneral}% en ${chartData.length} departamentos`}
              expanded={expanded}
            />
          )}
        </div>
      )}
    </ExpandablePanel>
  )
}
