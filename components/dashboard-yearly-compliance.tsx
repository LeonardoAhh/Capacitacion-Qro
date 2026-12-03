"use client"

import { TrendingUp } from "lucide-react"
import { Card } from "@/components/ui/card"
import { SeriesLineChart, type LineSeries } from "@/components/ui/line-chart"
import { Skeleton } from "@/components/ui/skeleton"
import {
  CHART_TOOLTIP_CLASS, ExpandablePanel, PanelEmpty, PanelError, panelChartClass,
} from "@/components/dashboard-panel"
import {
  useYearlyCompliance, COLORS_YEARLY as COLORS, type YearStats,
} from "@/lib/hooks/useYearlyCompliance"
import { cn } from "@/lib/utils"

const formatInt = (value: number) => value.toLocaleString("es-MX")

function CustomTooltip({ datum: row }: { datum: YearStats }) {
  return (
    <div className={CHART_TOOLTIP_CLASS}>
      <p className="mb-1.5 text-label-sm text-foreground">{row.year}</p>
      <div className="space-y-1 text-muted-foreground">
        {[
          { label: "Aprobados", value: row.aprobados, color: COLORS.aprobado, cls: "text-chart-1-deep" },
          { label: "Reprobados", value: row.reprobados, color: COLORS.reprobado, cls: "text-destructive" },
          { label: "Pendientes", value: row.pendientes, color: COLORS.pendiente, cls: "text-warning-deep" },
        ].map(r => (
          <div key={r.label} className="flex justify-between gap-4">
            <span className="flex items-center gap-1.5">
              <span className="size-2 shrink-0 rounded-sm" style={{ background: r.color }} aria-hidden="true" />
              {r.label}
            </span>
            <span className={cn("font-semibold", r.cls)}>{formatInt(r.value)}</span>
          </div>
        ))}
        <div className="mt-1 flex justify-between gap-4 border-t pt-1">
          <span>Cumplimiento</span>
          <span className="font-semibold text-chart-1-deep">{row.pct}%</span>
        </div>
        <div className="flex justify-between gap-4">
          <span>Empleados</span>
          <span className="font-medium text-foreground">{formatInt(row.empleados)}</span>
        </div>
      </div>
    </div>
  )
}

function SkeletonContent() {
  return (
    <div role="status" aria-label="Cargando cumplimiento por año de ingreso" className="space-y-4">
      <span className="sr-only">Cargando cumplimiento por año de ingreso…</span>
      {[65, 82, 48].map((w, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="h-4 w-12 shrink-0" />
          <Skeleton className="h-6 rounded-sm" style={{ width: `${w}%` }} />
        </div>
      ))}
    </div>
  )
}

const CHART_SERIES: readonly LineSeries<YearStats>[] = [
  { id: "aprobados", label: "Aprobados", color: COLORS.aprobado, getValue: row => row.aprobados, area: true, areaOpacity: 0.14, tip: true },
  { id: "reprobados", label: "Reprobados", color: COLORS.reprobado, getValue: row => row.reprobados },
  { id: "pendientes", label: "Pendientes", color: COLORS.pendiente, getValue: row => row.pendientes },
]

export default function DashboardYearlyCompliance() {
  const { loading, error, yearStats, cargar } = useYearlyCompliance()

  const isEmpty = yearStats.every(s => s.asignados === 0)
  const totalEmpleados = yearStats.reduce((s, y) => s + y.empleados, 0)
  const totalAprobados = yearStats.reduce((s, y) => s + y.aprobados, 0)
  const totalReprobados = yearStats.reduce((s, y) => s + y.reprobados, 0)
  const totalPendientes = yearStats.reduce((s, y) => s + y.pendientes, 0)
  const totalAsignados = yearStats.reduce((s, y) => s + y.asignados, 0)
  const pctGlobal = totalAsignados > 0 ? Math.round((totalAprobados / totalAsignados) * 100) : 0
  const ready = !loading && !error && !isEmpty

  return (
    <div className="space-y-4">
      <ExpandablePanel hideTitle variant="band" label="Por año de ingreso">
        {({ expanded, titleSlot }) => (
          <div className={cn(expanded && "flex min-h-0 flex-1 flex-col")}>
            {loading ? (
              <SkeletonContent />
            ) : error ? (
              <PanelError message={error} onRetry={() => void cargar()} />
            ) : isEmpty ? (
              <PanelEmpty
                icon={<TrendingUp className="size-6 text-muted-foreground" aria-hidden="true" />}
                title="Sin datos por año de ingreso."
              />
            ) : (
              <SeriesLineChart
                data={yearStats}
                series={CHART_SERIES}
                getXLabel={row => row.year}
                ariaLabel={`Cumplimiento por año de ingreso: ${pctGlobal}% global`}
                allowDecimals={false}
                plotClassName={panelChartClass(expanded, "h-60")}
                className={cn(expanded && "flex-1")}
                header={{
                // Título y cifra en la franja gris; el detalle se queda en la tarjeta.
                inline: true,
                container: titleSlot,
                  title: active => active ? `Ingreso ${active.year}` : "Cumplimiento global",
                  value: active => `${active ? active.pct : pctGlobal}%`,
                  caption: active => {
                    const emps = active ? active.empleados : totalEmpleados
                    const aprob = active ? active.aprobados : totalAprobados
                    const asig = active ? active.asignados : totalAsignados
                    return `${formatInt(emps)} empleados · ${formatInt(aprob)} de ${formatInt(asig)} cursos aprobados`
                  },
                  trailing: active => {
                    const rows = [
                      { label: "Aprobados", value: active ? active.aprobados : totalAprobados, color: COLORS.aprobado },
                      { label: "Reprobados", value: active ? active.reprobados : totalReprobados, color: COLORS.reprobado },
                      { label: "Pendientes", value: active ? active.pendientes : totalPendientes, color: COLORS.pendiente },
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
              />
            )}
          </div>
        )}
      </ExpandablePanel>

      {ready && (
        <Card className="p-(--card-padding)">
          <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 text-body-sm tabular-nums">
            {yearStats.map((s) => (
              <div key={s.year} className="contents">
                <span className="text-label-sm text-foreground">{s.year}</span>
                <div
                  role="progressbar"
                  aria-label={`Cumplimiento ${s.year}`}
                  aria-valuenow={s.pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-2 overflow-hidden rounded-sm bg-muted"
                >
                  <div
                    className="h-full rounded-sm transition-[width] duration-(--motion-layout-duration) motion-reduce:transition-none"
                    style={{ width: `${s.pct}%`, background: COLORS.aprobado }}
                  />
                </div>
                <span className="text-right text-muted-foreground">
                  {formatInt(s.aprobados)}/{formatInt(s.asignados)} cursos
                  <span className="ml-2 font-medium text-chart-1-deep">{s.pct}%</span>
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  )
}
