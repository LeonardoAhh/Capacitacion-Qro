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
  type DataTableSort,
  type DataTableInstance,
} from "@/components/ui/data-table"
import { EmployeeCell } from "@/components/ui/employee-cell"
import type { EmpleadoPromocion } from "@/lib/promociones/types"
import { getCriterionTone, getUnavailableCategoryLabel, PROMOTION_TABLE_COPY as COPY } from "@/lib/promociones/table-config"
import { calcularDesbloqueoExamen, formatMeses, ultimaEvaluacion } from "@/lib/promociones/utils"
import { getPromotionRowView } from "@/lib/promociones/table-view"
import { AptitudBadge } from "./prom-shared"

const NUMBER = "text-right text-body-sm"

interface Handlers {
  onVerDetalle: (emp: EmpleadoPromocion) => void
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

function Estado({ emp, conCategoria }: { emp: EmpleadoPromocion; conCategoria: boolean }) {
  return conCategoria
    ? <AptitudBadge status={getPromotionRowView(emp).aptitud} hasta={calcularDesbloqueoExamen(emp)} />
    : <Badge variant="outline" size="sm" className="text-muted-foreground">{getUnavailableCategoryLabel(emp.puesto)}</Badge>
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
      meta: { minWidth: 16, sortable: true },
      cell: ({ row, table }) => {
        const emp = row.original
        const visible = (id: string) => table.getColumn(id)?.getIsVisible() ?? false
        const detalle = conCategoria ? view(emp) : null
        return <>
          {/* Debajo del nombre, mientras su columna no cabe: puesto, departamento y sección, si la persona no los ocultó. */}
          {/* Botón para abrir la ficha con teclado; con mouse basta el clic en la fila. */}
          <button type="button" onClick={() => handlers.onVerDetalle(emp)} className="block w-full rounded-md text-left">
            <EmployeeCell numero={emp.numero ?? null} nombre={emp.nombre} hidden={[
              ...(visible("puesto") ? [{ text: emp.puesto, from: "@5xl" as const }] : []),
              ...(visible("departamento") ? [{ text: emp.departamento, from: "@6xl" as const }] : []),
              ...(visible("seccion") ? [{ text: emp.area, from: "@[82rem]" as const }] : []),
            ]} />
          </button>
          {/* En celular la fila es una sola columna: el estado y los criterios bajan aquí y se acomodan en vez de cortarse. */}
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 md:hidden">
            <Estado emp={emp} conCategoria={conCategoria} />
            {detalle && <span className="text-body-sm text-muted-foreground">
              {COPY.courses} <Criterio value={`${detalle.porcentajeCompletado}%`} cumple={detalle.cumpleCursos} /> · {COPY.performance}{" "}
              {detalle.evaluacion ? <Criterio value={detalle.evaluacion.calificacion} cumple={detalle.cumpleEvaluacion} /> : COPY.noEvaluation}
            </span>}
          </div>
        </>
      },
    }),
    column.display({
      id: "puesto",
      header: COPY.position,
      meta: { label: COPY.position, sortable: true, desde: "@5xl", width: 11, cellClassName: "truncate text-body-sm text-muted-foreground" },
      cell: ({ row }) => nombrePropio(row.original.puesto) || "-",
    }),
    column.display({
      id: "departamento",
      header: COPY.department,
      meta: { label: COPY.department, sortable: true, desde: "@6xl", width: 11, cellClassName: "truncate text-body-sm text-muted-foreground" },
      cell: ({ row }) => nombrePropio(row.original.departamento) || "-",
    }),
    column.display({
      id: "seccion",
      header: COPY.section,
      meta: { label: COPY.section, sortable: true, desde: "@[82rem]", width: 11, cellClassName: "truncate text-body-sm text-muted-foreground" },
      cell: ({ row }) => nombrePropio(row.original.area) || "-",
    }),
    column.display({
      id: "temporalidad",
      header: COPY.tenure,
      meta: { label: COPY.tenure, sortable: true, desde: "@4xl", width: 8, cellClassName: "text-body-sm" },
      cell: ({ row }) => {
        if (!conCategoria) return <SinDato />
        const detalle = view(row.original)
        return <Criterio value={formatMeses(detalle.meses)} cumple={detalle.cumpleTemporalidad} />
      },
    }),
    column.display({
      id: "cursos",
      header: COPY.courses,
      meta: { label: COPY.courses, sortable: true, width: 5, headClassName: "text-right", cellClassName: NUMBER },
      cell: ({ row }) => {
        if (!conCategoria) return <SinDato />
        const detalle = view(row.original)
        return <Criterio value={`${detalle.porcentajeCompletado}%`} cumple={detalle.cumpleCursos} />
      },
    }),
    column.display({
      id: "desempeno",
      header: COPY.performance,
      meta: { label: COPY.performance, sortable: true, width: 6, headClassName: "text-right", cellClassName: NUMBER },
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
      meta: { label: COPY.exam, sortable: true, width: 5, headClassName: "text-right", cellClassName: NUMBER },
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
      meta: { label: COPY.status, sortable: true, width: 9 },
      cell: ({ row }) => <Estado emp={row.original} conCategoria={conCategoria} />,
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
/** Con la ficha lateral abierta solo se ven Empleado y Estado. */
const COLUMNAS_CON_FICHA = ["empleado", "estado"] as const

export function PromotionTable({ tables, pagination, onRowClick, selectedRowId, conFicha, sort, onSortChange }: {
  tables: { con: Tabla; sin: Tabla }
  pagination?: DataTablePagination
  onRowClick: (emp: EmpleadoPromocion) => void
  selectedRowId: string | null
  conFicha: boolean
  sort: DataTableSort
  onSortChange: (sort: DataTableSort) => void
}) {
  const fila = { onRowClick, selectedRowId, soloColumnas: conFicha ? COLUMNAS_CON_FICHA : undefined, sort, onSortChange }
  const hayCon = tables.con.getRowModel().rows.length > 0
  const haySin = tables.sin.getRowModel().rows.length > 0
  // La página abarca las dos tablas: su pie va en la última que se ve.
  return <div className="space-y-4">
    {hayCon && <DataTable table={tables.con} caption={COPY.accessibleName} pagination={haySin ? undefined : pagination} {...fila} />}
    {haySin && <section aria-label={COPY.unavailableGroup} className="space-y-2">
      <p className="text-eyebrow uppercase text-muted-foreground">{COPY.unavailableGroup}</p>
      <DataTable table={tables.sin} caption={COPY.unavailableGroup} pagination={pagination} {...fila} />
    </section>}
  </div>
}
