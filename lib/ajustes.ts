import { useSyncExternalStore } from "react"

/** Parámetro con el que un enlace viejo a /ajustes abre el modal al llegar (next.config). */
export const AJUSTES_PARAM = "ajustes"

export type AjustesSeccion = "apariencia" | "asistente" | "avanzado" | "perfil" | "usuarios"

interface EstadoAjustes {
  abierto: boolean
  seccion: AjustesSeccion | null
}

const listeners = new Set<() => void>()
let estado: EstadoAjustes = { abierto: false, seccion: null }

function emitir(siguiente: EstadoAjustes) {
  estado = siguiente
  listeners.forEach(listener => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export const abrirAjustes = (seccion?: AjustesSeccion) =>
  emitir({ abierto: true, seccion: seccion ?? null })

export const cerrarAjustes = () =>
  emitir({ abierto: false, seccion: null })

/** Estado compartido del modal de Ajustes: el botón de la barra y el modal leen lo mismo. */
export function useAjustesAbierto() {
  return useSyncExternalStore(subscribe, () => estado.abierto, () => false)
}

/** Sección solicitada al abrir Ajustes desde otro punto (p. ej. Personalizar en el chat). */
export function useAjustesSeccionSolicitada() {
  return useSyncExternalStore(subscribe, () => estado.seccion, () => null)
}
