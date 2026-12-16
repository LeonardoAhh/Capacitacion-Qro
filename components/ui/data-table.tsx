"use client"

import type * as React from "react"

import { useState, type CSSProperties, type ReactNode } from "react"
import { SlidersHorizontal } from "lucide-react"
import {
  columnVisibilityFeature,
  createColumnHelper,
  functionalUpdate,
  tableFeatures,
  useTable,
  type ColumnVisibilityState,
  type DisplayColumnDef,
  type ReactTable,
  type Row,
  type RowData,
  type Updater,
} from "@tanstack/react-table"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { TablePagination, type TablePaginationProps } from "@/components/ui/table-pagination"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableLoadingRows, TableSortButton, tableAriaSort } from "@/components/ui/table"
import { useLecturaNavegador } from "@/lib/hooks/useLecturaNavegador"
import { cn } from "@/lib/utils"

interface DataTableColumnMeta {
  /** Nombre en el menú Columnas. */
  label?: string
  /**
   * Ancho en rem: el mínimo de la columna y su parte del espacio que sobra (crece en proporción con
   * las demás, así nada se corta mientras haya lugar).
   */
  width?: number
  /** Lo mismo para la columna de identidad (p. ej. Empleado), que declara este en lugar de `width`. */
  minWidth?: number
  /**
   * En celular solo se ven las columnas fijas (`enableHiding: false`) y las que llevan `mobile`;
   * desde md, lo que la persona deja marcado en Columnas.
   */
  mobile?: boolean
  /** Clases extra del encabezado (padding, alineación). */
  headClassName?: string
  /** Clases extra de la celda (tipografía, color, alineación). */
  cellClassName?: string
  /** El encabezado ordena la columna (con `sort` y `onSortChange` en DataTable). */
  sortable?: boolean
  /**
   * Ancho de la tabla (container query) desde el que se ve la columna, si está marcada en Columnas.
   * Más angosta, se oculta y su dato puede ir bajo el nombre (`EmployeeCell`, mismo corte). Elige un
   * corte donde quepan esta columna y todas las de antes: así la tabla de tablet no hace scroll.
   */
  desde?: DataTableCorte
}

export type DataTableCorte = "@4xl" | "@5xl" | "@6xl" | "@7xl" | "@[82rem]"
const MOSTRAR_DESDE: Record<DataTableCorte, string> = {
  "@4xl": "hidden @4xl:table-cell", "@5xl": "hidden @5xl:table-cell", "@6xl": "hidden @6xl:table-cell", "@7xl": "hidden @7xl:table-cell",
  "@[82rem]": "hidden @min-[82rem]:table-cell",
}

/** Orden de la tabla. Lo aplica la vista, que también pagina: DataTable solo recibe la página. */
export type DataTableSort = { columnId: string; direction: "asc" | "desc" } | null

/** Cada clic en el encabezado: ascendente, descendente y sin orden. */
function siguienteOrden(sort: DataTableSort, columnId: string): DataTableSort {
  if (sort?.columnId !== columnId) return { columnId, direction: "asc" }
  return sort.direction === "asc" ? { columnId, direction: "desc" } : null
}

// Tipo escrito a mano y pasado explícito: inferirlo con `typeof features` dependía del orden en que
// TypeScript revisaba los archivos y a veces dejaba `row`/`table` de las celdas como `any`.
type DataTableFeatures = {
  columnVisibilityFeature: typeof columnVisibilityFeature
  columnMeta: DataTableColumnMeta
}

const features = tableFeatures<DataTableFeatures>({
  columnVisibilityFeature,
  columnMeta: {} as DataTableColumnMeta,
})

export type DataTableColumnDef<T extends RowData> = DisplayColumnDef<DataTableFeatures, T, unknown>
export type DataTableInstance<T extends RowData> = ReactTable<DataTableFeatures, T>
export type DataTableRow<T extends RowData> = Row<DataTableFeatures, T>

/** Helper tipado para definir columnas: `dataTableColumns<Employee>().display({ ... })`. */
export function dataTableColumns<T extends RowData>() {
  return createColumnHelper<DataTableFeatures, T>()
}

const STORAGE_PREFIX = "tabla-columnas:"

function leerVisibilidad(raw: string | null): ColumnVisibilityState {
  if (!raw) return {}
  try {
    const value: unknown = JSON.parse(raw)
    if (!value || typeof value !== "object" || Array.isArray(value)) return {}
    return Object.fromEntries(Object.entries(value).filter(([, visible]) => typeof visible === "boolean"))
  } catch {
    return {}
  }
}

export interface DataTableVisibility {
  columnVisibility: ColumnVisibilityState
  onColumnVisibilityChange: (updater: Updater<ColumnVisibilityState>) => void
}

/**
 * Columnas que la persona ocultó, recordadas por tabla en este navegador (`storageKey`).
 * Una vista con dos tablas de las mismas columnas pasa la misma visibilidad a las dos.
 */
export function useDataTableVisibility(storageKey: string): DataTableVisibility {
  const key = STORAGE_PREFIX + storageKey
  const guardada = useLecturaNavegador(() => {
    try { return window.localStorage.getItem(key) } catch { return null }
  }, null)
  const [elegida, setElegida] = useState<ColumnVisibilityState | null>(null)
  const columnVisibility = elegida ?? leerVisibilidad(guardada)

  const onColumnVisibilityChange = (updater: Updater<ColumnVisibilityState>) => {
    const next = functionalUpdate(updater, columnVisibility)
    setElegida(next)
    try { window.localStorage.setItem(key, JSON.stringify(next)) } catch { /* sin almacenamiento: dura la sesión */ }
  }

  return { columnVisibility, onColumnVisibilityChange }
}

/**
 * Tabla con columnas que la persona puede ocultar (`visibility` de `useDataTableVisibility`).
 * La vista sigue filtrando y paginando: pasa en `data` solo las filas de la página.
 */
export function useDataTable<T extends RowData>({ data, columns, getRowId, visibility }: {
  data: readonly T[]
  columns: DataTableColumnDef<T>[]
  getRowId: (row: T) => string
  visibility: DataTableVisibility
}): DataTableInstance<T> {
  return useTable({
    features,
    data,
    columns,
    getRowId: row => getRowId(row),
    state: { columnVisibility: visibility.columnVisibility },
    onColumnVisibilityChange: visibility.onColumnVisibilityChange,
  })
}

/** Paginación del pie (TablePagination). */
export type DataTablePagination = TablePaginationProps

/**
 * Superficie de la tabla: Card con encabezado eyebrow sin fondo, como el resto del sistema.
 * `rowOverride` sustituye una fila completa (p. ej. `RemovedTableRow` mientras sale) y recibe
 * cuántas columnas se ven para su `colSpan`. Con `loadingRows`, la tabla muestra ese número de
 * filas de carga con las mismas columnas, en lugar de sus datos. Con `pagination`, la tabla termina
 * con un pie que muestra el rango ("1–12 de 379") y las flechas de página. Con `onRowClick`, la fila
 * abre su ficha (los botones y menús de adentro no) y `selectedRowId` la marca. Con `soloColumnas`
 * (p. ej. con una ficha lateral abierta) solo se ven esas columnas, sin tocar lo elegido en Columnas.
 * Con `sort` y `onSortChange`, los encabezados de columnas `sortable` ordenan al hacer clic.
 */
export function DataTable<T extends RowData>({ table, caption, rowOverride, loadingRows, pagination, className, tablaRef, onRowClick, selectedRowId, soloColumnas, sort, onSortChange }: {
  table: DataTableInstance<T>
  caption: string
  rowOverride?: (row: DataTableRow<T>, colSpan: number) => ReactNode
  loadingRows?: number
  pagination?: DataTablePagination
  className?: string
  /** Ref de la tarjeta (useFilasQueCaben: filas por página según el alto de la pantalla). */
  tablaRef?: React.Ref<HTMLDivElement>
  onRowClick?: (row: T) => void
  selectedRowId?: string | null
  soloColumnas?: readonly string[]
  sort?: DataTableSort
  onSortChange?: (sort: DataTableSort) => void
}) {
  const visibles = table.getVisibleLeafColumns().filter(column => !soloColumnas || soloColumnas.includes(column.id))
  const colSpan = visibles.length
  // Desde md la tabla no baja de la suma de sus columnas visibles: si no caben, hace scroll horizontal.
  const remDe = (column: (typeof visibles)[number]) => column.columnDef.meta?.width ?? column.columnDef.meta?.minWidth ?? 0
  const minRem = visibles.reduce((total, column) => total + remDe(column), 0)
  // El mínimo solo suma las columnas que se ven en cualquier ancho: las de `desde` aparecen cuando ya caben.
  const minBase = visibles.filter(column => !column.columnDef.meta?.desde).reduce((total, column) => total + remDe(column), 0)
  // Desde md, con espacio de sobra, cada columna crece en proporción a su ancho (no solo la de
  // identidad), así ocultar columnas no deja las demás cortadas junto a un nombre enorme. En celular
  // hay columnas ocultas que no cuentan: las de ancho fijo lo conservan y la de identidad toma el resto.
  const anchoDe = (column: (typeof visibles)[number]): CSSProperties | undefined => remDe(column) && minRem ? {
    "--col-pct": `${(remDe(column) / minRem) * 100}%`,
    ...(column.columnDef.meta?.width ? { "--col-rem": `${column.columnDef.meta.width}rem` } : {}),
  } as CSSProperties : undefined
  const soloDesdeMd = (column: (typeof visibles)[number]) => {
    const desde = column.columnDef.meta?.desde
    if (desde) return MOSTRAR_DESDE[desde]
    return column.getCanHide() && !column.columnDef.meta?.mobile ? "hidden md:table-cell" : undefined
  }

  return (
    <Card ref={tablaRef} className={cn("@container overflow-hidden", className)}>
      <Table className="table-fixed md:min-w-(--data-table-min)"
        style={minBase ? { "--data-table-min": `${minBase}rem` } as CSSProperties : undefined}>
        <caption className="sr-only">{caption}</caption>
        <TableHeader>
          {table.getHeaderGroups().map(group => (
            <TableRow key={group.id} className="hover:bg-transparent">
              {group.headers.filter(header => visibles.includes(header.column)).map(header => {
                const ordena = !!onSortChange && !!header.column.columnDef.meta?.sortable
                const direction = sort?.columnId === header.column.id ? sort.direction : null
                return (
                <TableHead key={header.id} scope="col" aria-sort={ordena ? tableAriaSort(direction) : undefined}
                  className={cn(soloDesdeMd(header.column), header.column.columnDef.meta?.width && "w-(--col-rem)",
                    remDe(header.column) > 0 && "md:w-(--col-pct)", header.column.columnDef.meta?.headClassName)}
                  style={anchoDe(header.column)}>
                  {header.isPlaceholder ? null : ordena ? (
                    <TableSortButton direction={direction} onClick={() => onSortChange?.(siguienteOrden(sort ?? null, header.column.id))}
                      title={direction === null ? "Ordenar ascendente" : direction === "asc" ? "Ordenar descendente" : "Quitar orden"}>
                      <table.FlexRender header={header} />
                    </TableSortButton>
                  ) : <table.FlexRender header={header} />}
                </TableHead>
                )
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {loadingRows ? (
            <TableLoadingRows rows={loadingRows} columns={visibles.map(column => cn(soloDesdeMd(column), column.columnDef.meta?.cellClassName))} />
          ) : table.getRowModel().rows.map(row => rowOverride?.(row, colSpan) ?? (
            <TableRow key={row.id} data-state={row.id === selectedRowId ? "selected" : undefined}
              className={onRowClick ? "cursor-pointer" : undefined}
              onClick={onRowClick ? event => {
                // Lo que viene de un menú (portal) o de un control de la fila no abre la ficha.
                const target = event.target as Element
                if (!event.currentTarget.contains(target) || target.closest("button, a, input, select, textarea, [role=menuitem]")) return
                onRowClick(row.original)
              } : undefined}>
              {row.getVisibleCells().filter(cell => visibles.includes(cell.column)).map(cell => (
                <TableCell key={cell.id} className={cn(soloDesdeMd(cell.column), cell.column.columnDef.meta?.cellClassName)}>
                  <table.FlexRender cell={cell} />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {pagination && <TablePagination {...pagination} />}
    </Card>
  )
}

/** Botón "Columnas" de la barra: marca qué columnas se ven; el menú sigue abierto al marcar. */
export function DataTableColumnsMenu<T extends RowData>({ table }: { table: DataTableInstance<T> }) {
  const columnas = table.getAllLeafColumns().filter(column => column.getCanHide())
  if (columnas.length === 0) return null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <SlidersHorizontal aria-hidden="true" />
          Columnas
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        {columnas.map(column => (
          <DropdownMenuCheckboxItem
            key={column.id}
            checked={column.getIsVisible()}
            onCheckedChange={checked => column.toggleVisibility(checked === true)}
            onSelect={event => event.preventDefault()}
          >
            {column.columnDef.meta?.label ?? column.id}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
