import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * Cajetín (firma Planta): el recuadro de datos de un plano técnico, arriba de la ficha de un
 * registro. Celdas de RecordField separadas por líneas de 1px (el fondo del `<dl>` asoma por el
 * gap), con el rótulo como etiqueta de plano. Usa un número par de celdas: van de dos en dos.
 */
export function Cajetin({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <dl className={cn(
      "grid grid-cols-2 gap-px overflow-hidden rounded-md border bg-border",
      "[&>div]:bg-card [&>div]:px-3 [&>div]:py-2 [&_dt]:text-eyebrow [&_dt]:uppercase",
      className,
    )}>
      {children}
    </dl>
  )
}
