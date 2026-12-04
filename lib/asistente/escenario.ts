"use client"

import { useSyncExternalStore } from "react"

/**
 * El escenario es el área de main (`.workspace-stage` de Dashboard). El asistente expandido se
 * monta ahí para ocupar exactamente el lugar del contenido, con el header y la barra lateral a la
 * vista. Cada página monta su propio Dashboard, así que se guarda el último que se registró.
 */
const escenarios: HTMLElement[] = []
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach(oyente => oyente())

function suscribir(oyente: () => void) {
  oyentes.add(oyente)
  return () => { oyentes.delete(oyente) }
}

/** Ref de callback para el contenedor de main: lo registra al montar y lo quita al desmontar. */
export function registrarEscenario(elemento: HTMLElement | null) {
  if (!elemento) return
  escenarios.push(elemento)
  avisar()
  return () => {
    const indice = escenarios.lastIndexOf(elemento)
    if (indice >= 0) escenarios.splice(indice, 1)
    avisar()
  }
}

/** Área de main en pantalla, o null si la página no tiene workspace. */
export function useEscenario(): HTMLElement | null {
  return useSyncExternalStore(suscribir, () => escenarios[escenarios.length - 1] ?? null, () => null)
}
