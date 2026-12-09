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
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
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
 * Superficie de la tabla: Card con encabezado eyebrow sobre fondo gris, como el resto del sistema.
 * `rowOverride` sustituye una fila completa (p. ej. `RemovedTableRow` mientras sale) y recibe
 * cuántas columnas se ven para su `colSpan`. Con `loadingRows`, la tabla muestra ese número de
 * filas de carga con las mismas columnas, en lugar de sus datos. Con `pagination`, la tabla termina
 * con un pie que muestra el rango ("1–12 de 379") y las flechas de página.
 */
export function DataTable<T extends RowData>({ table, caption, rowOverride, loadingRows, pagination, className, tablaRef }: {
  table: DataTableInstance<T>
  caption: string
  rowOverride?: (row: DataTableRow<T>, colSpan: number) => ReactNode
  loadingRows?: number
  pagination?: DataTablePagination
  className?: string
  /** Ref de la tarjeta (useFilasQueCaben: filas por página según el alto de la pantalla). */
  tablaRef?: React.Ref<HTMLDivElement>
}) {
  const visibles = table.getVisibleLeafColumns()
  const colSpan = visibles.length
  // Desde md la tabla no baja de la suma de sus columnas visibles: si no caben, hace scroll horizontal.
  const remDe = (column: (typeof visibles)[number]) => column.columnDef.meta?.width ?? column.columnDef.meta?.minWidth ?? 0
  const minRem = visibles.reduce((total, column) => total + remDe(column), 0)
  // Desde md, con espacio de sobra, cada columna crece en proporción a su ancho (no solo la de
  // identidad), así ocultar columnas no deja las demás cortadas junto a un nombre enorme. En celular
  // hay columnas ocultas que no cuentan: las de ancho fijo lo conservan y la de identidad toma el resto.
  const anchoDe = (column: (typeof visibles)[number]): CSSProperties | undefined => remDe(column) && minRem ? {
    "--col-pct": `${(remDe(column) / minRem) * 100}%`,
    ...(column.columnDef.meta?.width ? { "--col-rem": `${column.columnDef.meta.width}rem` } : {}),
  } as CSSProperties : undefined
  const soloDesdeMd = (column: (typeof visibles)[number]) =>
    column.getCanHide() && !column.columnDef.meta?.mobile ? "hidden md:table-cell" : undefined

  return (
    <Card ref={tablaRef} className={cn("overflow-hidden", className)}>
      <Table className="table-fixed md:min-w-(--data-table-min)"
        style={minRem ? { "--data-table-min": `${minRem}rem` } as CSSProperties : undefined}>
        <caption className="sr-only">{caption}</caption>
        <TableHeader>
          {table.getHeaderGroups().map(group => (
            <TableRow key={group.id} className="hover:bg-transparent">
              {group.headers.map(header => (
                <TableHead key={header.id} scope="col"
                  className={cn(soloDesdeMd(header.column), header.column.columnDef.meta?.width && "w-(--col-rem)",
                    remDe(header.column) > 0 && "md:w-(--col-pct)", header.column.columnDef.meta?.headClassName)}
                  style={anchoDe(header.column)}>
                  {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {loadingRows ? Array.from({ length: loadingRows }, (_, index) => (
            <TableRow key={index} aria-hidden="true" className="hover:bg-transparent">
              {visibles.map(column => (
                <TableCell key={column.id} className={cn(soloDesdeMd(column), column.columnDef.meta?.cellClassName)}>
                  <Skeleton className="h-4 w-3/4 max-w-full" />
                </TableCell>
              ))}
            </TableRow>
          )) : table.getRowModel().rows.map(row => rowOverride?.(row, colSpan) ?? (
            <TableRow key={row.id}>
              {row.getVisibleCells().map(cell => (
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
        <Button type="button" variant="outline" size="sm" className="touch-target">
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
