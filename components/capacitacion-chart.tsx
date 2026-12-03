"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { Building2, GraduationCap } from "lucide-react"
import { FilterBar, type Filter, type FilterFieldDef } from "@/components/ui/filter-token-bar"
import { SeriesLineChart, type LineSeries } from "@/components/ui/line-chart"
import { Skeleton } from "@/components/ui/skeleton"
import {
  CHART_TOOLTIP_CLASS, ExpandablePanel, PanelEmpty, PanelError, panelChartClass,
} from "@/components/dashboard-panel"
import { ALL_DEPARTMENTS } from "@/lib/constants/filters"
import { cn } from "@/lib/utils"
import {
  useCapacitacionChart,
  YEARS,
  COLORS_CHART as COLORS,
  type MonthlyPoint,
} from "@/lib/hooks/useCapacitacionChart"

function CustomTooltip({ datum }: { datum: MonthlyPoint }) {
  return (
    <div className={CHART_TOOLTIP_CLASS}>
      <p className="mb-1.5 text-label-sm text-foreground">{datum.month}</p>
      <div className="space-y-1">
        {YEARS.map(year => {
          const value = datum[year]
          return (
            <div key={year} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span className="size-2 shrink-0 rounded-sm" style={{ background: COLORS[year] }} aria-hidden="true" />
                {year}
              </span>
              <span className="font-medium text-foreground">
                {value} {value === 1 ? "curso" : "cursos"}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function SkeletonContent({ className }: { className: string }) {
  return (
    <div role="status" aria-label="Cargando cursos impartidos" className={className}>
      <span className="sr-only">Cargando cursos impartidos…</span>
      <Skeleton className="h-full w-full rounded-xl" />
    </div>
  )
}

const LATEST_YEAR = YEARS[YEARS.length - 1]

const SERIES: readonly LineSeries<MonthlyPoint>[] = YEARS.map((year): LineSeries<MonthlyPoint> => ({
  id: year,
  label: year,
  color: COLORS[year],
  getValue: point => Number(point[year]),
  area: year === LATEST_YEAR,
  areaOpacity: 0.14,
  tip: year === LATEST_YEAR,
  connectNulls: true,
}))

export default function CapacitacionChart() {
  const {
    loading, error, departments, selectedDept, setSelectedDept,
    chartData, yearTotals, refresh,
  } = useCapacitacionChart()

  const isEmpty = chartData.every(
    p => YEARS.every(year => p[year] === 0)
  )

  const latestTotal = yearTotals.find(item => item.year === LATEST_YEAR)?.total ?? 0

  const filterFields: FilterFieldDef[] = [
    {
      id: "departamento",
      label: "Departamento",
      icon: <Building2 aria-hidden="true" />,
      operators: [],
      options: [
        { value: ALL_DEPARTMENTS, label: "Todos" },
        ...departments.map(dept => ({ value: dept.id, label: nombrePropio(dept.name) })),
      ],
    },
  ]

  const filters: Filter[] = [
    { id: "departamento", field: "departamento", operator: "is", values: [selectedDept], locked: true },
  ]

  return (
    <ExpandablePanel hideTitle
      variant="band"
      label="Cursos impartidos"
      headerActions={
        <FilterBar
          hideAdd
          aria-label="Filtrar cursos impartidos por departamento"
          fields={filterFields}
          value={filters}
          onChange={next => {
            const value = next.find(item => item.field === "departamento")?.values[0]
            if (value && value !== selectedDept) setSelectedDept(value)
          }}
        />
      }
    >
      {({ expanded, titleSlot }) => (
        <div className={cn("space-y-4", expanded && "flex min-h-0 flex-1 flex-col")}>
          {loading ? (
            <SkeletonContent className={panelChartClass(expanded, "h-64")} />
          ) : error ? (
            <PanelError message={error} onRetry={refresh} />
          ) : isEmpty ? (
            <PanelEmpty
              icon={<GraduationCap className="size-6 text-muted-foreground" aria-hidden="true" />}
              title="Sin historial de cursos."
            />
          ) : (
            <SeriesLineChart
              data={chartData}
              series={SERIES}
              getXLabel={point => point.month}
              ariaLabel="Cursos únicos impartidos por mes y año"
              allowDecimals={false}
              plotClassName={panelChartClass(expanded, "h-72 dense:h-56")}
              className={cn(expanded && "flex-1")}
              header={{
                // Título y cifra en la franja gris; el detalle se queda en la tarjeta.
                inline: true,
                container: titleSlot,
                title: active => active ? `Cursos únicos · ${active.month} ${LATEST_YEAR}` : `Cursos únicos · ${LATEST_YEAR}`,
                value: active => {
                  const count = active ? active[LATEST_YEAR] : latestTotal
                  return `${count} ${count === 1 ? "curso" : "cursos"}`
                },
                caption: active => active
                  ? `Comparativa de ${active.month.toLowerCase()} en los últimos 3 años`
                  : "Acumulado anual por mes",
                trailing: active => (
                  <dl className="flex items-center divide-x divide-border">
                    {YEARS.map(year => {
                      const total = yearTotals.find(item => item.year === year)?.total ?? 0
                      const val = active ? active[year] : total
                      return (
                        <div key={year} className="px-3.5 first:pl-0 last:pr-0">
                          <dt className="flex items-center gap-1.5 text-body-sm text-muted-foreground">
                            <span className="size-2 shrink-0 rounded-sm" style={{ background: COLORS[year] }} aria-hidden="true" />
                            <span>{year}</span>
                          </dt>
                          <dd className="mt-0.5 text-label-sm tabular-nums text-foreground">{val}</dd>
                        </div>
                      )
                    })}
                  </dl>
                ),
              }}
              renderTooltip={datum => <CustomTooltip datum={datum} />}
            />
          )}
        </div>
      )}
    </ExpandablePanel>
  )
}
