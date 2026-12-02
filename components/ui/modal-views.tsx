"use client"

import { useRef, type ReactNode } from "react"
import { AnimatePresence, motion } from "framer-motion"

import { APP_TRANSITION_EASE, useAppReducedMotion } from "@/components/app-transition"
import { AutoHeight } from "@/components/ui/auto-height"
import { ModalBody } from "@/components/ui/responsive-shell"

const SLIDE_PX = 24

/**
 * Cuerpo de un modal con varias vistas (detalle, confirmación…) dentro del mismo ResponsiveShell.
 * `direction` 1 entra desde la derecha (vista más profunda) y -1 desde la izquierda (volver);
 * AutoHeight anima el alto entre vistas. Con movimiento reducido cambian sin desplazarse.
 */
export function ModalViews({ view, direction, focusOnEnter, onEnter, header, children }: {
  /** Clave de la vista actual: al cambiar, la anterior sale y la nueva entra. */
  view: string
  direction: number
  /** Al asentarse la vista, el foco va a ella para que el lector de pantalla la anuncie. */
  focusOnEnter: boolean
  /** Al asentarse una vista nueva (p. ej. llevar el foco a su primer campo en un asistente). */
  onEnter?: () => void
  /** Contenido opcional fijo sobre las vistas que no se desliza con ellas. */
  header?: ReactNode
  children: ReactNode
}) {
  const reducedMotion = useAppReducedMotion()
  const viewRef = useRef<HTMLDivElement>(null)
  const offset = reducedMotion ? 0 : SLIDE_PX

  return (
    // El relleno de ModalBody contiene el margen de AutoHeight (anillos de foco): sin scroll horizontal.
    <ModalBody>
      {header}
      <AutoHeight>
        <AnimatePresence mode="wait" initial={false} custom={direction}>
          <motion.div
            key={view}
            ref={viewRef}
            tabIndex={-1}
            className="outline-none"
            custom={direction}
            variants={{
              enter: (d: number) => ({ x: d * offset, opacity: 0 }),
              center: { x: 0, opacity: 1 },
              exit: (d: number) => ({ x: -d * offset, opacity: 0 }),
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: reducedMotion ? 0 : 0.22, ease: APP_TRANSITION_EASE }}
            onAnimationComplete={definition => {
              if (definition !== "center") return
              if (focusOnEnter) viewRef.current?.focus({ preventScroll: true })
              onEnter?.()
            }}
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </AutoHeight>
    </ModalBody>
  )
}
