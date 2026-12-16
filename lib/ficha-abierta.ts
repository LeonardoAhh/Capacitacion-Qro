"use client"

import { useEffect, useSyncExternalStore } from "react"

// Fichas laterales abiertas ahora: mientras haya alguna, la barra lateral se oculta sola.
let abiertas = 0
const avisos = new Set<() => void>()

function suscribir(aviso: () => void) {
  avisos.add(aviso)
  return () => { avisos.delete(aviso) }
}

/** La ficha avisa mientras está abierta junto al contenido. */
export function useAvisarFichaAbierta(abierta: boolean) {
  useEffect(() => {
    if (!abierta) return
    abiertas += 1
    avisos.forEach(aviso => aviso())
    return () => {
      abiertas -= 1
      avisos.forEach(aviso => aviso())
    }
  }, [abierta])
}

/** `true` mientras alguna ficha lateral está abierta. */
export function useHayFichaAbierta() {
  return useSyncExternalStore(suscribir, () => abiertas > 0, () => false)
}
