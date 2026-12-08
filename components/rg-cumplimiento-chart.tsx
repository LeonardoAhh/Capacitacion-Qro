"use client"
import { EmptyState } from "@/components/ui/empty-state"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { CalendarDays, CalendarRange, ShieldCheck } from "lucide-react"
import { FilterBar, type Filter, type FilterFieldDef } from "@/components/ui/filter-token-bar"
import { DeptPctLineChart } from "@/components/dept-pct-line-chart"
import { CHART_TOOLTIP_CLASS, ExpandablePanel, PanelChartSkeleton, PanelError } from "@/components/dashboard-panel"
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

export default function RgCumplimientoChart() {
  const {
    loading, error, quarter, setQuarter, año, setAño,
    chartData, totalGeneral, pctGeneral,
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
            <PanelChartSkeleton label="RG-REC-048" expanded={expanded} titleSlot={titleSlot} />
          ) : error ? (
            <PanelError message={error} onRetry={() => void cargar()} />
          ) : totalGeneral === 0 ? (
            <EmptyState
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
                // Título y cifra en la franja gris; el detalle de cada punto va en el tooltip.
                inline: true,
                container: titleSlot,
                title: active => active ? nombrePropio(active.departamento) : `RG-REC-048 · ${quarterLabel} ${año}`,
                value: active => {
                  const pct = active ? active.pct : pctGeneral
                  return (
                    <span className="inline-flex flex-wrap items-center gap-2.5">
                      <span>{pct}%</span>
                    </span>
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
