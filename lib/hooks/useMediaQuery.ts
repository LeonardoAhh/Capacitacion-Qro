"use client"

import { useSyncExternalStore } from "react"

// Los mismos breakpoints de Tailwind (sm 40rem, md 48rem, lg 64rem, xl 80rem): JS y CSS cambian juntos.
/** `sm`: celular grande en horizontal y arriba. */
export const SM_QUERY = "(min-width: 40rem)"
/** `md`: tablet y escritorio. */
export const DESKTOP_QUERY = "(min-width: 48rem)"
/** `lg`: escritorio. */
export const LG_QUERY = "(min-width: 64rem)"
/** `xl`: escritorio amplio. */
export const XL_QUERY = "(min-width: 80rem)"
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)"
/** "Aumentar contraste" del sistema: activa Contraste alto mientras la persona no elija en Ajustes. */
export const MORE_CONTRAST_QUERY = "(prefers-contrast: more)"
export const DARK_SCHEME_QUERY = "(prefers-color-scheme: dark)"

/** true mientras la media query se cumple; en el servidor, false. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    onChange => {
      const media = window.matchMedia(query)
      media.addEventListener("change", onChange)
      return () => media.removeEventListener("change", onChange)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}
