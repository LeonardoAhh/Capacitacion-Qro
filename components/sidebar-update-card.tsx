"use client"

import { AnimatePresence, motion } from "framer-motion"
import { APP_TRANSITION_EASE, APP_TRANSITION_EXIT_MS, useAppReducedMotion } from "@/components/app-transition"
import { Card } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
import { useVersionAlDia } from "@/lib/hooks/useVersionAlDia"

/** Desde dónde sube la tarjeta: el renglón de Novedades, justo debajo. */
const SALIDA_PX = 16

/**
 * Aviso en la barra lateral cuando esta sesión no tiene la versión publicada: toda la tarjeta es
 * el botón para actualizar. Entra subiendo desde Novedades, como si saliera de ahí. Se queda
 * visible hasta actualizar (no se cierra): una versión vieja puede guardar datos con reglas anteriores.
 */
export function SidebarUpdateCard() {
  const { desactualizada, actualizando, actualizar } = useVersionAlDia()
  const reducedMotion = useAppReducedMotion()
  const desplazamiento = reducedMotion ? 0 : SALIDA_PX

  return (
    <AnimatePresence initial={false}>
      {desactualizada && (
        <motion.div
          key="version-nueva"
          className="shrink-0 px-3 pb-2"
          initial={{ opacity: 0, y: desplazamiento, scale: reducedMotion ? 1 : 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: desplazamiento, scale: reducedMotion ? 1 : 0.96 }}
          transition={{ duration: reducedMotion ? 0 : APP_TRANSITION_EXIT_MS / 1000, ease: APP_TRANSITION_EASE }}
          style={{ transformOrigin: "bottom center" }}
        >
          <Card asChild interactive>
            <button type="button" onClick={() => void actualizar()} disabled={actualizando} aria-busy={actualizando || undefined}
              className="relative flex w-full items-start justify-between gap-2 px-3 py-2.5 text-left disabled:cursor-progress">
              {/* Punto de "hay algo nuevo" (como Novedades) con pulso; quieto con movimiento reducido. */}
              {!actualizando && (
                <span aria-hidden="true" className="pointer-events-none absolute -right-1 -top-1 flex size-2.5">
                  <span className="absolute inset-0 animate-ping rounded-sm bg-primary opacity-60 motion-reduce:animate-none" />
                  <span className="relative size-2.5 rounded-sm bg-primary" />
                </span>
              )}
              <span className="min-w-0">
                <span className="block text-body-sm font-medium text-foreground">Versión nueva</span>
                <span className="block text-body-sm text-muted-foreground">{actualizando ? "Actualizando…" : "Haz clic para actualizar."}</span>
              </span>
              {actualizando && <Spinner className="mt-0.5 text-muted-foreground" />}
            </button>
          </Card>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
