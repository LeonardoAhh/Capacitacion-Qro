import type { CSSProperties } from "react"
import { cn } from "@/lib/utils"

/**
 * Fondo de cuadrícula de puntos en el gris del borde del tema (claro y oscuro). Cubre su
 * contenedor posicionado y se desplaza con él. Para un panel que hace scroll, usa la
 * utilidad `dot-grid` directo en ese panel (globals.css).
 */
export function DotGrid({ spacing = 20, className }: {
  /** Distancia entre puntos en px. */
  spacing?: number
  className?: string
}) {
  return (
    <div
      aria-hidden="true"
      className={cn("dot-grid pointer-events-none absolute inset-0 rounded-[inherit]", className)}
      style={spacing === 20 ? undefined : { "--dot-grid-spacing": `${spacing}px` } as CSSProperties}
    />
  )
}
