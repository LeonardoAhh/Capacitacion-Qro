import { CompactPager } from "@/components/ui/compact-pager"

export interface TablePaginationProps {
  /** Página actual, desde 1. */
  page: number
  pageSize: number
  /** Filas en total (después de buscar y filtrar). */
  total: number
  onPageChange: (page: number) => void
  /** Nombre accesible de la paginación (p. ej. "Paginación de empleados"). */
  label?: string
}

const NUMERO = new Intl.NumberFormat("es-MX")

/**
 * Pie de una tabla paginada, dentro de su Card y después de la última fila: el rango visible a la
 * izquierda ("1–12 de 379") y las flechas a la derecha. Va fuera del scroll horizontal de la tabla,
 * así que las flechas no se mueven con las columnas. Arriba de los encabezados competía con ellos.
 */
export function TablePagination({ page, pageSize, total, onPageChange, label }: TablePaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const actual = Math.min(Math.max(1, page), totalPages)
  const desde = total === 0 ? 0 : (actual - 1) * pageSize + 1
  const hasta = Math.min(actual * pageSize, total)
  return (
    <div className="flex min-h-(--control-height) items-center gap-3 border-t pl-(--table-cell-padding-x) pr-1">
      <p className="text-body-sm tabular-nums text-muted-foreground">
        {NUMERO.format(desde)}–{NUMERO.format(hasta)} de {NUMERO.format(total)}
      </p>
      <div className="ml-auto">
        <CompactPager label={label} page={actual} totalPages={totalPages} onPageChange={onPageChange} />
      </div>
    </div>
  )
}
