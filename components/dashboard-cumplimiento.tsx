"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useState } from "react"
import { Building2, GraduationCap } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { FilterBar, type Filter, type FilterFieldDef } from "@/components/ui/filter-token-bar"
import { Skeleton } from "@/components/ui/skeleton"
import { DeptPctLineChart } from "@/components/dept-pct-line-chart"
import { CHART_TOOLTIP_CLASS, ExpandablePanel, PanelEmpty, PanelError } from "@/components/dashboard-panel"
import { ALL_DEPARTMENTS } from "@/lib/constants/filters"
import { useCumplimientoShared } from "@/components/dashboard-cumplimiento-context"
import {
  colorPct, textColorPct, META,
  COLORS_CUMPLIMIENTO as COLORS, type DeptCumplimiento,
} from "@/lib/hooks/useCumplimiento"
import { cn } from "@/lib/utils"

const formatInt = (value: number) => value.toLocaleString("es-MX")

function BarTooltip({ datum: d }: { datum: DeptCumplimiento }) {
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
          <span className={cn("font-semibold", textColorPct(d.pct))}>{d.pct}%</span>
        </div>
      </div>
    </div>
  )
}

function SkeletonContent() {
  return (
    <div role="status" aria-label="Cargando cumplimiento" className="space-y-3">
      <span className="sr-only">Cargando cumplimiento…</span>
      {[78, 55, 90, 42, 68].map((w, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="h-3.5 w-24 shrink-0" />
          <Skeleton className="h-5 rounded-sm" style={{ width: `${w}%` }} />
        </div>
      ))}
    </div>
  )
}

export default function DashboardCumplimiento() {
  const {
    loading, error, departments, deptData,
    totalAsignados, totalAprobados, totalReprobados, totalPendientes,
    cargar,
  } = useCumplimientoShared()

  const [deptFilter, setDeptFilter] = useState<string>(ALL_DEPARTMENTS)

  const filteredDeptData = deptFilter === ALL_DEPARTMENTS
    ? deptData
    : deptData.filter(d => d.departamento.toLowerCase() === deptFilter.toLowerCase())

  const fAsignados = deptFilter === ALL_DEPARTMENTS ? totalAsignados : filteredDeptData.reduce((s, d) => s + d.asignados, 0)
  const fAprobados = deptFilter === ALL_DEPARTMENTS ? totalAprobados : filteredDeptData.reduce((s, d) => s + d.aprobados, 0)
  const fReprobados = deptFilter === ALL_DEPARTMENTS ? totalReprobados : filteredDeptData.reduce((s, d) => s + d.reprobados, 0)
  const fPendientes = deptFilter === ALL_DEPARTMENTS ? totalPendientes : filteredDeptData.reduce((s, d) => s + d.pendientes, 0)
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
    <ExpandablePanel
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
      {({ expanded }) => (
        <div className={cn(expanded && "flex min-h-0 flex-1 flex-col")}>
          {loading ? (
            <SkeletonContent />
          ) : error ? (
            <PanelError message={error} onRetry={() => void cargar()} />
          ) : isEmpty ? (
            <PanelEmpty
              icon={<GraduationCap className="size-6 text-muted-foreground" aria-hidden="true" />}
              title="Sin datos de capacitación."
              hint="Configura puestos y cursos requeridos en Capacitación."
            />
          ) : filteredDeptData.length > 0 && (
            <DeptPctLineChart
              data={filteredDeptData}
              meta={META}
              ticks={[0, 25, 50, 80, 100]}
              colorOf={colorPct}
              metaLabel
              header={{
                title: active => active
                  ? active.departamento
                  : deptFilter === ALL_DEPARTMENTS
                    ? "Cumplimiento de cursos"
                    : deptFilter,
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
                  const aprob = active ? active.aprobados : fAprobados
                  const asig = active ? active.asignados : fAsignados
                  return `${formatInt(aprob)} de ${formatInt(asig)} cursos aprobados`
                },
                trailing: active => {
                  const rows = [
                    { label: "Aprobados", value: active ? active.aprobados : fAprobados, color: COLORS.aprobado },
                    { label: "Reprobados", value: active ? active.reprobados : fReprobados, color: COLORS.reprobado },
                    { label: "Pendientes", value: active ? active.pendientes : fPendientes, color: COLORS.pendiente },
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
              renderTooltip={datum => <BarTooltip datum={datum} />}
              ariaLabel={`Cumplimiento por departamento: ${pctGeneral}% en ${filteredDeptData.length} departamentos`}
              expanded={expanded}
            />
          )}
        </div>
      )}
    </ExpandablePanel>
  )
}
