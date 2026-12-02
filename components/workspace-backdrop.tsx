import type { ReactNode } from "react"
import { DotGrid } from "@/components/ui/dot-grid"
import { cn } from "@/lib/utils"

/**
 * Fondo de las pantallas fuera del workspace (login, carga, selección de espacio, mantenimiento,
 * errores y la guía pública): cuadrícula de puntos en el gris del tema, que se desplaza con el
 * contenido. Sin recorte, para no romper elementos sticky.
 */
export function WorkspaceBackdrop({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn("relative isolate min-h-dvh w-full flex-1 bg-card text-foreground md:min-h-0", className)}>
      <DotGrid />
      <div className="relative z-10 h-full w-full">{children}</div>
    </div>
  )
}
