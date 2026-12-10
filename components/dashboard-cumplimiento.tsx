"use client"
import { EmptyState } from "@/components/ui/empty-state"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useMemo, useState } from "react"
import { Building2, GraduationCap } from "lucide-react"
import { FilterBar, type Filter, type FilterFieldDef } from "@/components/ui/filter-token-bar"
import { DeptPctLineChart } from "@/components/dept-pct-line-chart"
import { CHART_TOOLTIP_CLASS, ExpandablePanel, PanelChartSkeleton, PanelError } from "@/components/dashboard-panel"
import { ALL_DEPARTMENTS } from "@/lib/constants/filters"
import { useCumplimientoShared } from "@/components/dashboard-cumplimiento-context"
import {
  colorPct, cumplimientoPorPuesto, textColorPct,
  COLORS_CUMPLIMIENTO as COLORS, type DeptCumplimiento,
} from "@/lib/hooks/useCumplimiento"
import { cn } from "@/lib/utils"

const formatInt = (value: number) => value.toLocaleString("es-MX")

function BarTooltip({ datum: d, meta, alerta }: { datum: DeptCumplimiento; meta: number; alerta: number }) {
  return (
    <div className={CHART_TOOLTIP_CLASS}>
      <p className="mb-1.5 truncate text-label-sm text-foreground">{nombrePropio(d.departamento)}</p>
      <div className="space-y-1 text-muted-foreground">
        {[
          { label: "Aprobados", value: d.aprobados, color: COLORS.aprobado, cls: "text-chart-1-deep" },
          { label: "Reprobados", value: d.reprobados, color: COLORS.reprobado, cls: "text-destructive" },
          { label: "Pendientes", value: d.pendientes, color: COLORS.pendiente, cls: "text-warning-deep" },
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
          <span className={cn("font-semibold", textColorPct(d.pct, meta, alerta))}>{d.pct}%</span>
        </div>
      </div>
    </div>
  )
}

export default function DashboardCumplimiento() {
  const {
    loading, error, departments, deptData, sourceData,
    totalAsignados, totalAprobados,
    meta, alerta, cargar,
  } = useCumplimientoShared()

  const [deptFilter, setDeptFilter] = useState<string>(ALL_DEPARTMENTS)
  const byPosition = deptFilter !== ALL_DEPARTMENTS

  // Con departamento seleccionado, el eje X pasa de departamentos a puestos de esa área.
  const chartData = useMemo(
    () => (byPosition ? cumplimientoPorPuesto(sourceData, deptFilter) : deptData),
    [byPosition, deptData, deptFilter, sourceData],
  )

  const fAsignados = byPosition ? chartData.reduce((s, d) => s + d.asignados, 0) : totalAsignados
  const fAprobados = byPosition ? chartData.reduce((s, d) => s + d.aprobados, 0) : totalAprobados
  const pctGeneral = fAsignados > 0 ? Math.round((fAprobados / fAsignados) * 100) : 0

  const isEmpty = fAsignados === 0

  const filterFields: FilterFieldDef[] = [
    {
      id: "departamento",
      label: "Departamento",
      icon: <Building2 aria-hidden="true" />,
      operators: [],
      options: [
        { value: ALL_DEPARTMENTS, label: "Todos" },
        ...departments.map(dept => ({ value: dept.name, label: nombrePropio(dept.name) })),
      ],
    },
  ]

  const filters: Filter[] = [
    { id: "departamento", field: "departamento", operator: "is", values: [deptFilter], locked: true },
  ]

  return (
    <ExpandablePanel hideTitle
      variant="band"
      label="Cumplimiento general"
      headerActions={
        <FilterBar
          hideAdd
          aria-label="Filtrar cumplimiento por departamento"
          fields={filterFields}
          value={filters}
          onChange={next => {
            const value = next.find(item => item.field === "departamento")?.values[0]
            if (value && value !== deptFilter) setDeptFilter(value)
          }}
        />
      }
    >
      {({ expanded, titleSlot }) => (
        <div className={cn(expanded && "flex min-h-0 flex-1 flex-col")}>
          {loading ? (
            <PanelChartSkeleton label="cumplimiento" expanded={expanded} titleSlot={titleSlot} />
          ) : error ? (
            <PanelError message={error} onRetry={() => void cargar()} />
          ) : isEmpty ? (
            <EmptyState
              icon={<GraduationCap className="size-6 text-muted-foreground" aria-hidden="true" />}
              title="Sin datos de capacitación."
              description="Configura puestos y cursos requeridos en Capacitación."
            />
          ) : chartData.length > 0 && (
            <DeptPctLineChart
              data={chartData}
              meta={meta}
              colorOf={pct => colorPct(pct, meta, alerta)}
              metaLabel
              header={{
                // Título y cifra en la franja gris; el detalle de cada punto va en el tooltip.
                inline: true,
                container: titleSlot,
                title: active => active
                  ? nombrePropio(active.departamento)
                  : byPosition
                    ? `${nombrePropio(deptFilter)} · por puesto`
                    : "Cumplimiento por Departamentos",
                value: active => {
                  const pct = active ? active.pct : pctGeneral
                  return `${pct}%`
                },
              }}
              renderTooltip={datum => <BarTooltip datum={datum} meta={meta} alerta={alerta} />}
              ariaLabel={byPosition
                ? `Cumplimiento por puesto en ${nombrePropio(deptFilter)}: ${pctGeneral}% en ${chartData.length} puestos`
                : `Cumplimiento por departamento: ${pctGeneral}% en ${chartData.length} departamentos`}
              expanded={expanded}
            />
          )}
        </div>
      )}
    </ExpandablePanel>
  )
}
