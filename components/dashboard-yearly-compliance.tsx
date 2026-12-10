"use client"
import { EmptyState } from "@/components/ui/empty-state"

import { useState } from "react"
import { CalendarRange, TrendingUp } from "lucide-react"
import { ModalBody, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { SeriesLineChart, type LineSeries } from "@/components/ui/line-chart"
import { BotonFranja, CHART_TOOLTIP_CLASS, ExpandablePanel, PanelChartSkeleton, PanelError, panelChartClass } from "@/components/dashboard-panel"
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

const CHART_SERIES: readonly LineSeries<YearStats>[] = [
  { id: "aprobados", label: "Aprobados", color: COLORS.aprobado, getValue: row => row.aprobados, area: true, areaOpacity: 0.14, tip: true },
  { id: "reprobados", label: "Reprobados", color: COLORS.reprobado, getValue: row => row.reprobados },
  { id: "pendientes", label: "Pendientes", color: COLORS.pendiente, getValue: row => row.pendientes },
]

export default function DashboardYearlyCompliance() {
  const { loading, error, yearStats, cargar } = useYearlyCompliance()

  const isEmpty = yearStats.every(s => s.asignados === 0)
  const totalAprobados = yearStats.reduce((s, y) => s + y.aprobados, 0)
  const totalAsignados = yearStats.reduce((s, y) => s + y.asignados, 0)
  const pctGlobal = totalAsignados > 0 ? Math.round((totalAprobados / totalAsignados) * 100) : 0
  const ready = !loading && !error && !isEmpty
  const [desgloseAbierto, setDesgloseAbierto] = useState(false)

  return (
    <>
      <ExpandablePanel hideTitle variant="band" label="Por año de ingreso"
        botones={ready && (
          <BotonFranja pista="Cumplimiento por año" label="Ver cumplimiento por año de ingreso" onClick={() => setDesgloseAbierto(true)}>
            <CalendarRange aria-hidden="true" />
          </BotonFranja>
        )}>
        {({ expanded, titleSlot }) => (
          <div className={cn(expanded && "flex min-h-0 flex-1 flex-col")}>
            {loading ? (
              <PanelChartSkeleton label="cumplimiento por año de ingreso" expanded={expanded} titleSlot={titleSlot} />
            ) : error ? (
              <PanelError message={error} onRetry={() => void cargar()} />
            ) : isEmpty ? (
              <EmptyState
                icon={<TrendingUp className="size-6 text-muted-foreground" aria-hidden="true" />}
                title="Sin datos por año de ingreso."
              />
            ) : (
              <SeriesLineChart
                data={yearStats}
                series={CHART_SERIES.map(s => ({ ...s, parcialDesde: anioEnCurso(yearStats) }))}
                getXLabel={row => row.year}
                ariaLabel={`Cumplimiento por año de ingreso: ${pctGlobal}% global`}
                allowDecimals={false}
                plotClassName={panelChartClass(expanded)}
                className={cn(expanded && "flex-1")}
                header={{
                // Título y cifra en la franja gris; el detalle de cada punto va en el tooltip.
                inline: true,
                container: titleSlot,
                  title: active => active ? `Ingreso ${active.year}` : "Cumplimiento General por Año",
                  value: active => `${active ? active.pct : pctGlobal}%`,
                }}
                renderTooltip={datum => <CustomTooltip datum={datum} />}
              />
            )}
          </div>
        )}
      </ExpandablePanel>

      <ResponsiveShell open={desgloseAbierto} onClose={() => setDesgloseAbierto(false)} size="xl"
        title="Cumplimiento por año de ingreso" description="Cursos aprobados de los asignados, según el año en que ingresó cada persona.">
        <ModalHeader title="Cumplimiento por año de ingreso" onClose={() => setDesgloseAbierto(false)} />
        <ModalBody>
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
        </ModalBody>
      </ResponsiveShell>
    </>
  )
}

/** El año actual sigue sumando ingresos y cursos: su tramo va punteado. Sin él en los datos, nada. */
function anioEnCurso(stats: readonly YearStats[]): number | undefined {
  const i = stats.findIndex(s => s.year === String(new Date().getFullYear()))
  return i < 0 ? undefined : i
}
