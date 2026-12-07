import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/** `<dl>` para RecordField `inline`: columna de etiquetas angosta y valores al lado. */
export const RECORD_FIELDS_INLINE = "grid grid-cols-[6.5rem_minmax(0,1fr)] items-baseline gap-x-4 gap-y-2.5"

/**
 * Un dato de solo lectura en la ficha de un registro (va dentro de un `<dl>`): etiqueta en gris y
 * valor debajo. Sin valor muestra una raya. `wide` ocupa las dos columnas de la cuadrícula.
 * `inline`: etiqueta y valor en la misma fila, para fichas densas (el `<dl>` usa RECORD_FIELDS_INLINE).
 */
export function RecordField({ label, children, wide, inline }: { label: string; children?: ReactNode; wide?: boolean; inline?: boolean }) {
  const vacio = children === null || children === undefined || children === ""
  const valor = vacio ? "—" : children
  if (inline) {
    return (
      <div className="contents">
        <dt className="text-body-sm text-muted-foreground">{label}</dt>
        <dd className="min-w-0 break-words text-body-sm text-foreground">{valor}</dd>
      </div>
    )
  }
  return (
    <div className={cn("min-w-0", wide && "sm:col-span-2")}>
      <dt className="text-body-sm text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 break-words text-label-sm text-foreground">{valor}</dd>
    </div>
  )
}
