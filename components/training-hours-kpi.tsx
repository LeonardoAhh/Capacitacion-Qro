"use client"
import { EmptyState } from "@/components/ui/empty-state"

import { useMemo, useState } from "react"
import { BadgeAlert, BookOpen, CalendarRange, Clock, TrendingDown, TrendingUp, Users } from "lucide-react"
import { ModalBody, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { SeriesLineChart } from "@/components/ui/line-chart"
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion"
import { BotonFranja, CHART_TOOLTIP_CLASS, ExpandablePanel, PanelChartSkeleton, PanelError, panelChartClass } from "@/components/dashboard-panel"
import { cn } from "@/lib/utils"
import { useTrainingHours, type TrainingHoursYearStat } from "@/lib/hooks/useTrainingHours"

const formatNumber = (value: number) => value.toLocaleString("es-MX", { maximumFractionDigits: 2 })
const monthLabel = (month: number) => new Date(2000, month - 1).toLocaleString("es-MX", { month: "short" }).replace(".", "")
const capitalize = (text: string) => (text ? text[0].toUpperCase() + text.slice(1) : text)

interface MonthlyHoursPoint {
  key: string
  axisLabel: string
  fullLabel: string
  hours: number
  uniqueEmployees: number
  uniqueCourses: number
  inductionCourses: number
}

function buildMonthlySeries(years: readonly TrainingHoursYearStat[]): MonthlyHoursPoint[] {
  const flat: MonthlyHoursPoint[] = []
  for (const yearStat of years) {
    const shortYear = yearStat.year.slice(-2)
    for (const m of yearStat.months) {
      const mes = capitalize(monthLabel(m.month))
      flat.push({
        key: `${yearStat.year}-${String(m.month).padStart(2, "0")}`,
        axisLabel: `${mes} ${shortYear}`,
        fullLabel: `${mes} ${yearStat.year}`,
        hours: m.hours,
        uniqueEmployees: m.uniqueEmployees,
        uniqueCourses: m.uniqueCourses,
        inductionCourses: m.inductionCourses,
      })
    }
  }
  const firstActive = flat.findIndex(p => p.hours > 0)
  if (firstActive < 0) return []
  let lastActive = flat.length - 1
  while (lastActive > firstActive && flat[lastActive].hours === 0) lastActive -= 1
  return flat.slice(firstActive, lastActive + 1)
}

function MonthHoursTooltip({ datum }: { datum: MonthlyHoursPoint }) {
  const rows = [
    { icon: Clock, label: "Horas", value: `${formatNumber(datum.hours)} h` },
    { icon: Users, label: "Empleados", value: datum.uniqueEmployees },
    { icon: BookOpen, label: "Cursos", value: datum.uniqueCourses },
  ]
  return (
    <div data-testid="hours-kpi-tooltip" className={cn(CHART_TOOLTIP_CLASS, "min-w-48 space-y-1")}>
      <p className="text-label-sm text-foreground">{datum.fullLabel}</p>
      {rows.map(({ icon: Icon, label: rowLabel, value }) => (
        <p key={rowLabel} className="flex items-center justify-between gap-4 text-muted-foreground">
          <span className="flex items-center gap-1.5"><Icon className="size-3.5" aria-hidden="true" />{rowLabel}</span>
          <span className="text-foreground">{value}</span>
        </p>
      ))}
    </div>
  )
}

function YearRow({ year, previous }: { year: TrainingHoursYearStat; previous: TrainingHoursYearStat | null }) {
  const change = previous && previous.totalHours > 0 ? ((year.totalHours - previous.totalHours) / previous.totalHours) * 100 : null
  const Trend = change !== null && change < 0 ? TrendingDown : TrendingUp
  return (
    <AccordionItem value={year.year} className="border-b-0">
      <AccordionTrigger className="gap-3 px-(--card-padding) hover:no-underline">
        <span data-testid={`hours-kpi-year-${year.year}`} className="flex min-w-0 flex-1 flex-col gap-0.5 text-left @lg:flex-row @lg:items-center @lg:justify-between @lg:gap-4">
          <span className="flex items-center gap-2">
            <span className="text-label-sm tabular-nums text-foreground">{year.year}</span>
            {change !== null && (
              <span className={cn("flex items-center gap-0.5 text-body-sm tabular-nums", change > 0 ? "text-chart-1-deep" : change < 0 ? "text-destructive" : "text-muted-foreground")}>
                {change !== 0 && <Trend className="size-3.5" aria-hidden="true" />}
                {change > 0 ? "+" : ""}{change.toFixed(1)}%
                <span className="sr-only"> frente al año anterior</span>
              </span>
            )}
          </span>
          <span className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-body-sm tabular-nums text-muted-foreground">
            <span className="text-label-sm text-foreground">{formatNumber(year.totalHours)} h</span>
            <span>{year.uniqueEmployees} empleados</span>
            <span>{year.coursesWithDuration} cursos</span>
          </span>
        </span>
      </AccordionTrigger>
      <AccordionContent className="px-(--card-padding)">
        <p className="mb-2 text-body-sm text-muted-foreground">Cursos únicos por mes</p>
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {year.months.map(m => (
            <li key={m.month} className="rounded-md border px-3 py-2">
              <p className="text-eyebrow uppercase text-muted-foreground">{monthLabel(m.month)}</p>
              <p className="text-label-sm tabular-nums text-foreground">{m.uniqueCourses}</p>
              {m.inductionCourses > 0 && (
                <p className="truncate text-body-sm tabular-nums text-muted-foreground">{m.inductionCourses} inducción</p>
              )}
            </li>
          ))}
        </ul>
      </AccordionContent>
    </AccordionItem>
  )
}

/** Horas de capacitación: gráfica mensual; el desglose por año se abre en un modal desde la franja. */
export default function TrainingHoursKPI() {
  const { loading, error, years, coursesWithDurationCount, refresh } = useTrainingHours()
  const [desgloseAbierto, setDesgloseAbierto] = useState(false)

  const monthlySeries = useMemo(() => buildMonthlySeries(years), [years])
  const grandTotal = years.reduce((s, y) => s + y.totalHours, 0)
  const hasNoDuration = coursesWithDurationCount === 0
  const periodo = `${years.length} ${years.length === 1 ? "año" : "años"}`
  const ready = !loading && !error && !hasNoDuration && years.length > 0

  return (
    <>
      <ExpandablePanel variant="band" hideTitle label="Horas de capacitación" testId="training-hours-kpi-card"
        botones={ready && (
          <BotonFranja pista="Horas por año" label="Ver horas por año" onClick={() => setDesgloseAbierto(true)}>
            <CalendarRange aria-hidden="true" />
          </BotonFranja>
        )}>
        {({ expanded, titleSlot }) => (
          <>
            {loading ? (
              <PanelChartSkeleton label="horas de capacitación" expanded={expanded} titleSlot={titleSlot} />
            ) : error ? (
              <PanelError message={error} onRetry={refresh} />
            ) : hasNoDuration || monthlySeries.length === 0 ? (
              <EmptyState
                icon={hasNoDuration
                  ? <BadgeAlert className="size-6 text-warning-deep" aria-hidden="true" />
                  : <Clock className="size-6 text-muted-foreground" aria-hidden="true" />}
                title={hasNoDuration ? "Falta capturar la duración de los cursos." : "Sin historial reciente."}
              />
            ) : (
              <SeriesLineChart
                testId="hours-kpi-chart"
                data={monthlySeries}
                getXLabel={d => d.axisLabel}
                ariaLabel={`Horas de capacitación por mes en los últimos ${periodo}: ${formatNumber(grandTotal)} horas totales`}
                header={{
                  title: active => active ? active.fullLabel : "Horas de hombre",
                  value: active => `${formatNumber(active ? active.hours : grandTotal)} h`,
                  // Una línea en la franja gris, en lugar del nombre del panel (al ampliar, el nombre vuelve).
                  inline: true,
                  container: titleSlot,
                }}
                formatY={v => formatNumber(v)}
                allowDecimals={false}
                plotClassName={panelChartClass(expanded)}
                className={cn(expanded && "flex-1")}
                series={[
                  {
                    id: "hours",
                    label: "Horas",
                    color: "hsl(var(--chart-1))",
                    getValue: d => d.hours,
                    area: true,
                    tip: true,
                  },
                ]}
                renderTooltip={d => <MonthHoursTooltip datum={d} />}
              />
            )}
          </>
        )}
      </ExpandablePanel>

      <ResponsiveShell open={desgloseAbierto} onClose={() => setDesgloseAbierto(false)} size="xl"
        title="Horas hombre por año" description="Horas, empleados y cursos de cada año; abre uno para ver sus cursos por mes.">
        <ModalHeader title="Horas hombre por año" onClose={() => setDesgloseAbierto(false)} />
        <ModalBody>
          <Accordion type="single" collapsible data-testid="hours-kpi-year-list" className="@container divide-y overflow-hidden rounded-md border">
            {years.map((year, index) => <YearRow key={year.year} year={year} previous={index > 0 ? years[index - 1] : null} />)}
          </Accordion>
        </ModalBody>
      </ResponsiveShell>
    </>
  )
}
