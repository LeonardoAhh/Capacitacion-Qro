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
  /** Entradas de presentaciones (novedades, configurar cuenta): más pausadas que la interfaz. Solo JS. */
  lento: 0.5,
  /** Indicadores que se repiten (escribiendo, cargando): un ciclo por segundo. Solo JS. */
  latido: 1,
  /** Contadores y barras de avance que se llenan al presentarse. Solo JS. */
  conteo: 1.1,
  /** --motion-ease-out: sale rápido y frena suave. */
  easeOut: [0.22, 1, 0.36, 1] as const,
  /** Para lo que se va: acelera al salir (sin token CSS; solo salidas animadas en JS). */
  easeIn: [0.4, 0, 1, 1] as const,
} as const

/**
 * Resortes de M3 Expressive (MotionScheme.expressive). damping = amortiguación × 2√rigidez, con masa 1.
 * Espacial (posición, tamaño, forma): rápido 800/0.6, normal 380/0.8, lento 200/0.8.
 * Efectos (opacidad, color): sin rebote, 3800 / 1600 / 800. Espejo CSS: --motion-ease-spring*.
 */
export const SPRINGS = {
  /** Hoja que sube desde abajo: espacial normal. */
  sheet: { type: "spring", stiffness: 380, damping: 31.2 },
  /** Fichas de filtros que aparecen: espacial rápido. */
  chip: { type: "spring", stiffness: 800, damping: 33.9 },
} as const satisfies Record<string, Transition>
