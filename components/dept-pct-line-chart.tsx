"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import type { ReactNode } from "react"
import { SeriesLineChart, type LineHeaderConfig } from "@/components/ui/line-chart"
import { panelChartClass } from "@/components/dashboard-panel"
import { cn } from "@/lib/utils"

export interface DeptPct {
  departamento: string
  pct: number
}

/** Ancho mínimo por departamento: con muchos, la gráfica hace scroll horizontal en vez de encimar nombres. */
const MIN_WIDTH_PER_DEPT = 72
const abrevDept = (departamento: string) => {
  const nombre = nombrePropio(departamento)
  return nombre.length <= 12 ? nombre : `${nombre.substring(0, 11)}…`
}

/** Porcentaje por departamento en línea curva con área suave, meta de referencia y puntos por estado. */
export function DeptPctLineChart<T extends DeptPct>({
  data, meta, ticks, colorOf, header, renderTooltip, ariaLabel, expanded, animate = true, metaLabel = false,
}: {
  data: T[]
  meta: number
  ticks: number[]
  colorOf: (pct: number) => string
  header?: LineHeaderConfig<T>
  renderTooltip: (datum: T) => ReactNode
  ariaLabel: string
  expanded: boolean
  animate?: boolean
  /** Muestra "Meta N%" sobre la línea de referencia. */
  metaLabel?: boolean
}) {
  return (
    <SeriesLineChart
      data={data}
      getXLabel={item => abrevDept(item.departamento)}
      ariaLabel={ariaLabel}
      header={header}
      yDomain={[0, 100]}
      yTicks={ticks}
      formatY={value => `${value}%`}
      referenceLine={{ value: meta, label: metaLabel ? `Meta ${meta}%` : undefined }}
      minPointWidth={MIN_WIDTH_PER_DEPT}
      angledXLabels
      animate={animate}
      plotClassName={panelChartClass(expanded, "h-80")}
      className={cn(expanded && "flex-1")}
      series={[
        {
          id: "pct",
          label: "Cumplimiento",
          color: "hsl(var(--muted-foreground))",
          getValue: item => item.pct,
          area: true,
          areaOpacity: 0.1,
          pointColor: item => colorOf(item.pct),
          valueLabel: item => `${item.pct}%`,
        },
      ]}
      renderTooltip={datum => renderTooltip(datum)}
    />
  )
}
