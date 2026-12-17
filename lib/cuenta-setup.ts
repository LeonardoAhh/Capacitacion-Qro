import { useSyncExternalStore } from "react"

const listeners = new Set<() => void>()
let abierto = false

function cambiar(valor: boolean) {
  if (abierto === valor) return
  abierto = valor
  listeners.forEach(listener => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** Abre la guía de configuración inicial de cuenta (también reutilizable desde Ajustes > Perfil). */
export const abrirConfiguracionCuenta = () => cambiar(true)
export const cerrarConfiguracionCuenta = () => cambiar(false)

export function useConfiguracionCuentaAbierta() {
  return useSyncExternalStore(subscribe, () => abierto, () => false)
}
