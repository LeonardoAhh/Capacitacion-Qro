"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import type { ReactNode } from "react"
import { Badge } from "@/components/ui/badge"
import {
  DataTable,
  dataTableColumns,
  useDataTable,
  useDataTableVisibility,
  type DataTableColumnDef,
  type DataTablePagination,
  type DataTableInstance,
} from "@/components/ui/data-table"
import { EmployeeCell } from "@/components/ui/employee-cell"
import type { EmpleadoPromocion } from "@/lib/promociones/types"
import { getCriterionTone, getUnavailableCategoryLabel, PROMOTION_TABLE_COPY as COPY } from "@/lib/promociones/table-config"
import { formatMeses, ultimaEvaluacion } from "@/lib/promociones/utils"
import { getPromotionRowView } from "@/lib/promociones/table-view"
import { AptitudBadge } from "./prom-shared"
import { PromAccionesMenu } from "./prom-acciones-menu"

const NUMBER = "text-right text-body-sm tabular-nums"

interface Handlers {
  onVerDetalle: (emp: EmpleadoPromocion) => void
  onPromover: (emp: EmpleadoPromocion) => void
  onCapturarExamen: (emp: EmpleadoPromocion) => void
}

type Tabla = DataTableInstance<EmpleadoPromocion>

/** Valor de un criterio: en rojo solo si no cumple (el color no es la única señal). */
function Criterio({ value, cumple }: { value: ReactNode; cumple: boolean | null }) {
  return <span className={getCriterionTone(cumple)}>
    {value}{cumple === false && <span className="sr-only"> ({COPY.doesNotMeet.toLowerCase()})</span>}
  </span>
}

/** Sin categoría no hay criterios que medir. */
function SinDato() {
  return <span className="text-muted-foreground"><span aria-hidden="true">{COPY.unavailableValue}</span><span className="sr-only">{COPY.notApplicable}</span></span>
}

/**
 * Columnas de Categorías. Las dos tablas (con y sin categoría para promover) comparten ids, anchos
 * y la elección del menú Columnas; solo cambia lo que muestra cada celda.
 */
function columnas(conCategoria: boolean, handlers: Handlers): DataTableColumnDef<EmpleadoPromocion>[] {
  const column = dataTableColumns<EmpleadoPromocion>()
  const view = (emp: EmpleadoPromocion) => getPromotionRowView(emp)

  return [
    column.display({
      id: "empleado",
      header: COPY.employee,
      enableHiding: false,
      meta: { minWidth: 16 },
      cell: ({ row, table }) => {
        const emp = row.original
        const visible = (id: string) => table.getColumn(id)?.getIsVisible() ?? false
        const detalle = conCategoria ? view(emp) : null
        return <>
          {/* En celular, debajo del nombre: puesto y departamento, si la persona no los ocultó. */}
          <EmployeeCell numero={emp.numero ?? null} nombre={emp.nombre} hidden={[
            ...(visible("puesto") ? [{ text: emp.puesto, from: "md" as const }] : []),
            ...(visible("departamento") ? [{ text: emp.departamento, from: "md" as const }] : []),
          ]} />
          {detalle && <span className="block truncate text-body-sm text-muted-foreground md:hidden">
            {COPY.courses} <Criterio value={`${detalle.porcentajeCompletado}%`} cumple={detalle.cumpleCursos} /> · {COPY.performance}{" "}
            {detalle.evaluacion ? <Criterio value={detalle.evaluacion.calificacion} cumple={detalle.cumpleEvaluacion} /> : COPY.noEvaluation}
          </span>}
        </>
      },
    }),
    column.display({
      id: "puesto",
      header: COPY.position,
      meta: { label: COPY.position, width: 11, cellClassName: "truncate text-body-sm text-muted-foreground" },
      cell: ({ row }) => nombrePropio(row.original.puesto) || "-",
    }),
    column.display({
      id: "departamento",
      header: COPY.department,
      meta: { label: COPY.department, width: 11, cellClassName: "truncate text-body-sm text-muted-foreground" },
      cell: ({ row }) => nombrePropio(row.original.departamento) || "-",
    }),
    column.display({
      id: "temporalidad",
      header: COPY.tenure,
      meta: { label: COPY.tenure, width: 8, cellClassName: "text-body-sm" },
      cell: ({ row }) => {
        if (!conCategoria) return <SinDato />
        const detalle = view(row.original)
        return <Criterio value={formatMeses(detalle.meses)} cumple={detalle.cumpleTemporalidad} />
      },
    }),
    column.display({
      id: "cursos",
      header: COPY.courses,
      meta: { label: COPY.courses, width: 5, headClassName: "text-right", cellClassName: NUMBER },
      cell: ({ row }) => {
        if (!conCategoria) return <SinDato />
        const detalle = view(row.original)
        return <Criterio value={`${detalle.porcentajeCompletado}%`} cumple={detalle.cumpleCursos} />
      },
    }),
    column.display({
      id: "desempeno",
      header: COPY.performance,
      meta: { label: COPY.performance, width: 6, headClassName: "text-right", cellClassName: NUMBER },
      cell: ({ row }) => {
        if (!conCategoria) {
          const evaluacion = ultimaEvaluacion(row.original.evaluaciones)
          return evaluacion ? evaluacion.calificacion : <span className="text-muted-foreground">{COPY.noEvaluation}</span>
        }
        const detalle = view(row.original)
        return detalle.evaluacion
          ? <Criterio value={detalle.evaluacion.calificacion} cumple={detalle.cumpleEvaluacion} />
          : <span className="text-muted-foreground">{COPY.noEvaluation}</span>
      },
    }),
    column.display({
      id: "examen",
      header: COPY.exam,
      meta: { label: COPY.exam, width: 5, headClassName: "text-right", cellClassName: NUMBER },
      cell: ({ row }) => {
        const emp = row.original
        if (!conCategoria) return <SinDato />
        return emp.calificacionExamen != null
          ? <Criterio value={emp.calificacionExamen} cumple={view(emp).cumpleExamen} />
          : <span className="text-muted-foreground">{COPY.unavailableValue}</span>
      },
    }),
    column.display({
      id: "estado",
      header: COPY.status,
      meta: { label: COPY.status, width: 9, mobile: true },
      cell: ({ row }) => conCategoria
        ? <AptitudBadge status={view(row.original).aptitud} />
        : <Badge variant="outline" size="sm" className="text-muted-foreground">{getUnavailableCategoryLabel(row.original.puesto)}</Badge>,
    }),
    column.display({
      id: "acciones",
      header: () => <span className="sr-only">{COPY.actions}</span>,
      enableHiding: false,
      // Sin padding vertical: el botón de 44px no debe hacer la fila más alta que el nombre.
      meta: { width: 3.5, headClassName: "px-1", cellClassName: "px-1 py-0 text-center" },
      cell: ({ row }) => {
        const emp = row.original
        return conCategoria
          ? <PromAccionesMenu empleado={emp} onVerDetalle={() => handlers.onVerDetalle(emp)} onPromover={() => handlers.onPromover(emp)} onCapturarExamen={() => handlers.onCapturarExamen(emp)} />
          : <PromAccionesMenu empleado={emp} onVerDetalle={() => handlers.onVerDetalle(emp)} />
      },
    }),
  ]
}

/**
 * Las dos tablas de Categorías con una sola elección de columnas: `con` también alimenta el
 * botón Columnas de la barra y las filas de carga.
 */
export function usePromotionTables({ conCategoria, sinCategoria, handlers }: {
  conCategoria: EmpleadoPromocion[]
  sinCategoria: EmpleadoPromocion[]
  handlers: Handlers
}): { con: Tabla; sin: Tabla } {
  const visibility = useDataTableVisibility("categorias-empleados")
  const getRowId = (emp: EmpleadoPromocion) => emp.id
  const con = useDataTable({ data: conCategoria, columns: columnas(true, handlers), getRowId, visibility })
  const sin = useDataTable({ data: sinCategoria, columns: columnas(false, handlers), getRowId, visibility })
  return { con, sin }
}

export function PromotionTableSkeleton({ table, rows }: { table: Tabla; rows: number }) {
  return <DataTable table={table} caption="Cargando categorías" loadingRows={rows} />
}

/**
 * Seguimiento de promociones: quienes no tienen categoría para promover van en una segunda
 * tabla con su propio rótulo.
 */
export function PromotionTable({ tables, pagination }: { tables: { con: Tabla; sin: Tabla }; pagination?: DataTablePagination }) {
  const hayCon = tables.con.getRowModel().rows.length > 0
  const haySin = tables.sin.getRowModel().rows.length > 0
  // La página abarca las dos tablas: su pie va en la última que se ve.
  return <div className="space-y-4">
    {hayCon && <DataTable table={tables.con} caption={COPY.accessibleName} pagination={haySin ? undefined : pagination} />}
    {haySin && <section aria-label={COPY.unavailableGroup} className="space-y-2">
      <p className="text-eyebrow uppercase text-muted-foreground">{COPY.unavailableGroup}</p>
      <DataTable table={tables.sin} caption={COPY.unavailableGroup} pagination={pagination} />
    </section>}
  </div>
}
