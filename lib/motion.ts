import type { Transition } from "framer-motion"

/**
 * Tokens de movimiento para framer-motion: espejo en segundos de los --motion-* de app/globals.css
 * (framer no lee variables CSS). Si cambias uno, cambia el otro.
 */
export const MOTION = {
  /** --motion-menu-duration */
  menu: 0.13,
  /** --motion-fast-duration: cambios de estado y salidas. */
  fast: 0.15,
  /** --motion-base-duration: aperturas de superficies. */
  base: 0.2,
  /** --motion-layout-duration: anchos y posiciones del layout. */
  layout: 0.28,
  /** --motion-ease-out: sale rápido y frena suave. */
  easeOut: [0.22, 1, 0.36, 1] as const,
  /** Para lo que se va: acelera al salir (sin token CSS; solo salidas animadas en JS). */
  easeIn: [0.4, 0, 1, 1] as const,
} as const

/** Resortes: hoja que sube desde abajo y fichas de filtros que aparecen. */
export const SPRINGS = {
  sheet: { type: "spring", stiffness: 380, damping: 38 },
  chip: { type: "spring", stiffness: 560, damping: 34, mass: 0.7 },
} as const satisfies Record<string, Transition>
