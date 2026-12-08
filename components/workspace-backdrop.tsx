import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * Fondo de las pantallas fuera del workspace (login, carga, selección de espacio, mantenimiento,
 * errores y la guía pública): superficie limpia del tema sin patrón de puntos.
 */
export function WorkspaceBackdrop({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn("relative isolate min-h-dvh w-full flex-1 bg-background text-foreground md:min-h-0", className)}>
      <div className="relative z-10 h-full w-full">{children}</div>
    </div>
  )
}
