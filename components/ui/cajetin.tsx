import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * Cajetín (firma Planta): el recuadro de datos de un plano técnico, arriba de la ficha de un
 * registro. Celdas de RecordField con el rótulo como etiqueta de plano, separadas solo por líneas
 * interiores de 1px: el contenedor (modal o tarjeta) ya pone el borde de afuera. La columna
 * izquierda queda alineada con el resto de la ficha. Usa un número par de celdas: van de dos en dos.
 */
export function Cajetin({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <dl className={cn(
      "grid grid-cols-2 [&_dt]:text-eyebrow [&_dt]:uppercase",
      "[&>div]:py-2 [&>div:nth-child(odd)]:border-r [&>div:nth-child(odd)]:pr-3 [&>div:nth-child(even)]:pl-3 [&>div:nth-child(n+3)]:border-t",
      className,
    )}>
      {children}
    </dl>
  )
}
