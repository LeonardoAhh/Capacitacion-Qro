import { useSyncExternalStore } from "react"

/** Parámetro con el que un enlace viejo a /ajustes abre el modal al llegar (next.config). */
export const AJUSTES_PARAM = "ajustes"

const listeners = new Set<() => void>()
let abierto = false

function cambiar(valor: boolean) {
  abierto = valor
  listeners.forEach(listener => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export const abrirAjustes = () => cambiar(true)
export const cerrarAjustes = () => cambiar(false)

/** Estado compartido del modal de Ajustes: el botón de la barra y el modal leen lo mismo. */
export function useAjustesAbierto() {
  return useSyncExternalStore(subscribe, () => abierto, () => false)
}
