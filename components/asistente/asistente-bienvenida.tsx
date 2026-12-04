"use client"

import { AnimatePresence, motion } from "framer-motion"
import { ArrowUpRight, X } from "lucide-react"
import { useAppReducedMotion } from "@/components/app-transition"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

/**
 * Bienvenida de 라흐 al entrar después de iniciar sesión: tarjeta junto a la rana con el saludo,
 * quién es y el resumen real del día (del pulso). Mientras el pulso llega, una línea en carga.
 */
export function AsistenteBienvenida({
  visible,
  saludo,
  nombreAsistente,
  resumen,
  side,
  onAbrir,
  onResumen,
  onCerrar,
}: {
  visible: boolean
  saludo: string
  nombreAsistente: string
  /** Resumen real del día; null mientras se consulta, undefined si no se pudo obtener. */
  resumen: string | null | undefined
  side: "left" | "right"
  onAbrir: () => void
  onResumen: () => void
  onCerrar: () => void
}) {
  const reduced = useAppReducedMotion()
  const shift = side === "left" ? 12 : -12

  return (
    <AnimatePresence>
      {visible && (
        // Región con nombre y no role="dialog": no es modal, y la regla global de [role="dialog"]
        // (globals.css, sheets y drawers) le quitaba el padding inferior.
        <motion.section
          aria-label={`Bienvenida de ${nombreAsistente}`}
          initial={reduced ? { opacity: 0 } : { opacity: 0, x: shift, y: 8, scale: 0.94 }}
          animate={reduced ? { opacity: 1 } : { opacity: 1, x: 0, y: 0, scale: 1 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, x: shift, scale: 0.96 }}
          transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 380, damping: 30, delay: 0.35 }}
          className={cn(
            "pointer-events-auto absolute bottom-2 w-80 max-w-[calc(100vw-7rem)] rounded-xl ui-floating-surface bg-card p-4 text-left",
            side === "left" ? "right-full mr-2 origin-bottom-right" : "left-full ml-2 origin-bottom-left",
          )}
        >
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-label-sm text-foreground">{saludo}</p>
              <p className="text-body-sm text-muted-foreground">
                Soy {nombreAsistente}, tu asistente. Pregúntame cómo hacer algo o qué está pendiente.
              </p>
              <p className="text-body-sm text-muted-foreground">
                Iré sumando funciones para que el sistema sea más fácil de usar y haga más cosas por ti.
              </p>
            </div>
            <button
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar bienvenida"
              className="-mr-1.5 -mt-1.5 grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>

          {resumen !== undefined && (
            <div className="mt-3 border-t pt-3" aria-live="polite">
              <p className="text-eyebrow uppercase text-muted-foreground">Hoy</p>
              {resumen === null ? (
                <Skeleton className="mt-1.5 h-4 w-4/5" aria-label="Consultando el resumen del día" />
              ) : (
                <button
                  type="button"
                  onClick={onResumen}
                  className="group mt-1 flex w-full items-start gap-1 rounded-sm text-left text-body-sm text-foreground transition-colors hover:text-primary-text"
                >
                  <span className="min-w-0 flex-1">{resumen}</span>
                  <ArrowUpRight className="mt-0.5 size-3.5 shrink-0 text-muted-foreground group-hover:text-primary-text" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          {/* Si la tarjeta se angosta, los botones bajan de línea en vez de salirse del borde. */}
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={onCerrar}>Más tarde</Button>
            <Button type="button" size="sm" onClick={onAbrir}>Abrir asistente</Button>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  )
}
