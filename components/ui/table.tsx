"use client"

import * as React from "react"
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react"

import { cn } from "@/lib/utils"
import { useResalteCambio } from "@/components/ui/resalte-cambio"
import { Pista } from "@/components/ui/tooltip"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import type { Ilustracion } from "@/components/ui/ilustraciones"

const Table = React.forwardRef<
  HTMLTableElement,
  React.HTMLAttributes<HTMLTableElement>
>(({ className, ...props }, ref) => (
  <div className="relative w-full overflow-x-auto overflow-y-hidden">
    <table
      ref={ref}
      className={cn("w-full caption-bottom text-body-md", className)}
      {...props}
    />
  </div>
))
Table.displayName = "Table"

const TableHeader = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  // Encabezado sin fondo, solo su hairline inferior; los rótulos de plano los pone TableHead.
  // Las filas de encabezado no se resaltan al pasar el mouse: no son seleccionables.
  <thead ref={ref} className={cn("[&_tr]:border-b [&_tr]:hover:bg-transparent", className)} {...props} />
))
TableHeader.displayName = "TableHeader"

const TableBody = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tbody
    ref={ref}
    className={cn("[&_tr:last-child]:border-0", className)}
    {...props}
  />
))
TableBody.displayName = "TableBody"

const TableFooter = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tfoot
    ref={ref}
    className={cn(
      "border-t font-medium [&>tr]:last:border-b-0 [&_tr]:hover:bg-transparent",
      className
    )}
    {...props}
  />
))
TableFooter.displayName = "TableFooter"

/** Con `onClick`, la fila se abre al tocarla: cursor de mano y el mismo hover de fila, sin sombra (ya está dentro de una Card). */
const TableRow = React.forwardRef<
  HTMLTableRowElement,
  React.HTMLAttributes<HTMLTableRowElement> & {
    /** Firma de lo que muestra la fila (p. ej. sus campos unidos): si cambia ya mostrada, se resalta un momento. */
    marca?: string
  }
>(({ className, marca, ...props }, ref) => {
  const resalte = useResalteCambio(marca)
  return (
    <tr
      ref={ref}
      className={cn(
        "border-b transition-[background-color,box-shadow] duration-(--motion-fast-duration) hover:bg-row-hover data-[state=selected]:bg-muted",
        props.onClick && "cursor-pointer",
        resalte,
        className
      )}
      {...props}
    />
  )
})
TableRow.displayName = "TableRow"

const TableHead = React.forwardRef<
  HTMLTableCellElement,
  React.ThHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <th
    ref={ref}
    className={cn(
      // Rótulo de plano: eyebrow en mayúsculas con espacio entre letras (globals.css).
      "h-(--table-head-height) whitespace-nowrap px-(--table-cell-padding-x) text-left align-middle text-eyebrow uppercase text-muted-foreground [&:has([role=checkbox])]:pr-0",
      className
    )}
    {...props}
  />
))
TableHead.displayName = "TableHead"

const TableCell = React.forwardRef<
  HTMLTableCellElement,
  React.TdHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <td
    ref={ref}
    className={cn("px-(--table-cell-padding-x) py-(--table-cell-padding-y) align-middle [&:has([role=checkbox])]:pr-0", className)}
    {...props}
  />
))
TableCell.displayName = "TableCell"

const TableCaption = React.forwardRef<
  HTMLTableCaptionElement,
  React.HTMLAttributes<HTMLTableCaptionElement>
>(({ className, ...props }, ref) => (
  <caption
    ref={ref}
    className={cn("mt-4 text-body-md text-muted-foreground", className)}
    {...props}
  />
))
TableCaption.displayName = "TableCaption"

/**
 * Filas de carga: tantas como `rows`, con las mismas columnas que la tabla real (`columns`: la clase de
 * cada celda, para ocultarla por tamaño y alinearla), así al llegar los datos nada brinca. Van en TableBody.
 */
function TableLoadingRows({ rows, columns }: { rows: number; columns: readonly (string | undefined)[] }) {
  return Array.from({ length: rows }, (_, index) => (
    <TableRow key={index} aria-hidden="true" className="hover:bg-transparent">
      {columns.map((columna, col) => (
        <TableCell key={col} className={columna}>
          {/* En línea: sigue la alineación de la celda (text-right, text-center). */}
          <Skeleton className="inline-block h-4 w-3/4 max-w-full align-middle" />
        </TableCell>
      ))}
    </TableRow>
  ))
}

/** Tabla sin registros: una fila con EmptyState a todo lo ancho. `ilustracion` solo si la lista aún no tiene nada. */
function TableEmptyRow({ colSpan, ilustracion, children }: { colSpan: number; ilustracion?: Ilustracion; children: React.ReactNode }) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={colSpan} className="p-0 normal-case">
        <EmptyState ilustracion={ilustracion}>{children}</EmptyState>
      </TableCell>
    </TableRow>
  )
}

export type TableSortDirection = "asc" | "desc" | null

/** `aria-sort` del encabezado según la dirección de su orden. */
function tableAriaSort(direction: TableSortDirection): React.AriaAttributes["aria-sort"] {
  return direction === "asc" ? "ascending" : direction === "desc" ? "descending" : "none"
}

/**
 * Encabezado que ordena la columna al hacer clic: va dentro de TableHead (que lleva
 * `aria-sort={tableAriaSort(direction)}`). La flecha muestra el orden actual; sin orden, la doble
 * flecha (↑↓) indica que se puede ordenar. `title` dice qué hará el siguiente clic.
 */
function TableSortButton({ direction, onClick, title, children, className }: {
  direction: TableSortDirection
  onClick: () => void
  title?: string
  children: React.ReactNode
  className?: string
}) {
  const Icon = direction === "asc" ? ArrowUp : direction === "desc" ? ArrowDown : ArrowUpDown
  return (
    <Pista texto={title}>
      <button type="button" onClick={onClick}
        className={cn("-mx-1 inline-flex items-center gap-1 rounded-md px-1 uppercase transition-colors hover:text-foreground", direction && "text-foreground", className)}>
        {children}
        <Icon aria-hidden="true" className="size-3.5 shrink-0" />
      </button>
    </Pista>
  )
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
  TableSortButton,
  TableLoadingRows,
  TableEmptyRow,
  tableAriaSort,
}
