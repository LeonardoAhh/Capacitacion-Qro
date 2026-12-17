import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import { KICKER } from "@/components/ui/section-title"

/** Marcas de regla cada 2rem, finas, del color del borde (como la escala de un plano). */
const REGLA = "hsl(var(--border)) 0 1px, transparent 1px 2rem"

/**
 * Fondo de las pantallas fuera del workspace (login, carga, mantenimiento,
 * errores y la guía pública). Identidad Planta: una hoja de plano de ingeniería, con marco fino,
 * regla en los bordes superior e izquierdo y un cajetín abajo a la derecha. Todo en el color del
 * borde, estático y decorativo; en el teléfono solo queda el marco.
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
      {/* Mismo radio que la bandeja y las tarjetas (rounded-xl = --radius-card); la regla y el cajetín se recortan en las esquinas. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-3 overflow-hidden rounded-xl border border-border sm:inset-6">
        <div className="absolute inset-x-0 top-0 hidden h-1.5 sm:block" style={{ backgroundImage: `repeating-linear-gradient(to right, ${REGLA})` }} />
        <div className="absolute inset-y-0 left-0 hidden w-1.5 sm:block" style={{ backgroundImage: `repeating-linear-gradient(to bottom, ${REGLA})` }} />
        <div className="absolute bottom-0 right-0 hidden border-l border-t border-border px-3 py-1.5 sm:block">
          <p className={KICKER}>ViñoPlastic</p>
        </div>
      </div>
      <div className="relative z-10 h-full w-full">{children}</div>
    </div>
  )
}
