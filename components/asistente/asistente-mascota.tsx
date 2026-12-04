"use client"

import type { CSSProperties, HTMLAttributes, ReactNode, Ref } from "react"
import { motion } from "framer-motion"
import type { FrogMascotState } from "@/components/ui/ai-agent-mascot"
import { FrogMascotLazy } from "@/components/ui/ai-agent-mascot-lazy"
import { useAppReducedMotion } from "@/components/app-transition"
import { cn } from "@/lib/utils"
import { Pista } from "@/components/ui/tooltip"

/**
 * Asistente cerrado: la rana flotante con sus globos de bienvenida y de
 * sugerencia por página. Al dar la bienvenida da un salto de saludo en su lugar.
 */
export function AsistenteMascota({
  nombre,
  mascotState,
  fabRef,
  posicion,
  arrastre,
  arrastrando,
  saludando,
  globos,
  onAbrir,
}: {
  nombre: string
  mascotState: FrogMascotState
  fabRef: Ref<HTMLDivElement>
  posicion: CSSProperties | undefined
  arrastre: HTMLAttributes<HTMLElement>
  arrastrando: boolean
  saludando: boolean
  globos: ReactNode
  onAbrir: () => void
}) {
  const reduced = useAppReducedMotion()
  const saltar = saludando && !reduced

  return (
    // Al cerrar el asistente la rana reaparece con un rebote; al abrirlo se encoge y se va.
    <motion.div
      ref={fabRef}
      style={posicion}
      initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: 1, transition: reduced ? { duration: 0.15 } : { type: "spring", stiffness: 500, damping: 22 } }}
      exit={reduced ? { opacity: 0, transition: { duration: 0.1 } } : { opacity: 0, scale: 0.6, transition: { duration: 0.12 } }}
      className={cn(
        "fixed z-(--z-flotante) print:hidden",
        !posicion && "bottom-(--notice-edge) right-(--notice-edge) mb-[env(safe-area-inset-bottom)]",
      )}
    >
      {globos}
      <motion.div
        animate={saltar ? { y: [0, 10, -18, 0], scale: [1, 0.9, 1.08, 1] } : { y: 0, scale: 1 }}
        transition={saltar ? { duration: 0.7, times: [0, 0.2, 0.55, 1], ease: "easeOut" } : { duration: 0 }}
      >
        <Pista texto={`Abrir ${nombre}`}><button
          type="button"
          aria-label={`Abrir ${nombre}`}
          {...arrastre}
          onClick={onAbrir}
          className={cn(
            "flex size-20 touch-none select-none items-center justify-center rounded-xl transition-transform duration-(--motion-fast-duration) hover:scale-105",
            arrastrando ? "cursor-grabbing scale-105" : "cursor-grab",
          )}
        >
          <FrogMascotLazy state={mascotState} tamano="mediana" name={nombre} showTag={false} followPointer className="pointer-events-none" />
        </button></Pista>
      </motion.div>
    </motion.div>
  )
}
