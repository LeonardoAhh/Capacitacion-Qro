"use client"

import { AnimatePresence, motion } from "framer-motion"
import { X } from "lucide-react"
import { useAppReducedMotion } from "@/components/app-transition"
import { cn } from "@/lib/utils"

/**
 * Globito flotante breve junto a la mascota 3D cerrada: se acomoda a izquierda o derecha
 * según el lado de la pantalla donde esté 라흐 y nunca roba el foco.
 */
export function AsistenteGlobo({
  visible,
  texto,
  side,
  onSelect,
  onDismiss,
}: {
  visible: boolean
  texto: string
  side: "left" | "right"
  onSelect: () => void
  onDismiss: () => void
}) {
  const reduced = useAppReducedMotion()
  const shift = side === "left" ? 6 : -6

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={reduced ? { opacity: 0 } : { opacity: 0, x: shift, scale: 0.96 }}
          animate={reduced ? { opacity: 1 } : { opacity: 1, x: 0, scale: 1 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, x: shift, scale: 0.96 }}
          transition={reduced ? { duration: 0 } : { duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className={cn(
            "pointer-events-auto absolute top-1/2 flex w-max max-w-56 -translate-y-1/2 items-start gap-1 rounded-xl ui-floating-surface bg-card py-2 pl-3 pr-1.5 text-left",
            side === "left" ? "right-full mr-2" : "left-full ml-2",
          )}
        >
          <button
            type="button"
            onClick={onSelect}
            className="min-w-0 flex-1 text-left text-body-sm text-foreground transition-colors hover:text-primary-text"
          >
            {texto}
          </button>
          <button
            type="button"
            onClick={event => {
              event.stopPropagation()
              onDismiss()
            }}
            aria-label="Ocultar aviso de 라흐"
            className="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
