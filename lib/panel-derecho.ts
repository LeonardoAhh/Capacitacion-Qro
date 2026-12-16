"use client"

import { useSyncExternalStore } from "react"

/**
 * Panel derecho del workspace (components/ui/side-panel): lo comparten el asistente y los avisos,
 * y solo uno está abierto a la vez. Guarda:
 * - la clave del panel abierto, para que el botón del header y el panel se entiendan aunque vivan
 *   en lugares distintos (el asistente está en el layout para conservar la conversación);
 * - el lugar a la derecha del workspace donde se monta el panel en escritorio (lo registra
 *   WorkspaceShell; se usa el último que se registró).
 */
const lugares: HTMLElement[] = []
let abierto: string | null = null
/** El último cambio: con `de` y `a` a la vez, un panel reemplazó a otro. */
let cambio: { de: string | null; a: string | null } = { de: null, a: null }
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach(oyente => oyente())

function suscribir(oyente: () => void) {
  oyentes.add(oyente)
  return () => { oyentes.delete(oyente) }
}

/** Ref de callback para el lugar del panel: lo registra al montar y lo quita al desmontar. */
export function registrarLugarPanel(elemento: HTMLElement | null) {
  if (!elemento) return
  lugares.push(elemento)
  avisar()
  return () => {
    const indice = lugares.lastIndexOf(elemento)
    if (indice >= 0) lugares.splice(indice, 1)
    avisar()
  }
}

/** Lugar del panel en pantalla, o null si la página no tiene workspace. */
export function useLugarPanel(): HTMLElement | null {
  return useSyncExternalStore(suscribir, () => lugares[lugares.length - 1] ?? null, () => null)
}

/** true si hay algún panel abierto (la barra lateral se oculta mientras tanto). */
export function useHayPanelAbierto(): boolean {
  return useSyncExternalStore(suscribir, () => abierto !== null, () => false)
}

/** true si el panel con esa clave es el abierto. */
export function usePanelAbierto(clave: string): boolean {
  return useSyncExternalStore(suscribir, () => abierto === clave, () => false)
}

function fijar(valor: string | null) {
  if (valor === abierto) return
  cambio = { de: abierto, a: valor }
  abierto = valor
  avisar()
}

export const ultimoCambio = () => cambio

/** Abre ese panel; si había otro abierto, lo reemplaza. */
export const abrirPanel = (clave: string) => fijar(clave)
/** Cierra ese panel solo si es el abierto (no cierra otro que lo haya reemplazado). */
export const cerrarPanel = (clave: string) => { if (abierto === clave) fijar(null) }
export const alternarPanel = (clave: string) => fijar(abierto === clave ? null : clave)
