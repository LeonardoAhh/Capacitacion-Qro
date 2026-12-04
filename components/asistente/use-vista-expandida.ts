"use client"

import { useCallback, useState } from "react"

const CLAVE = "asistente-expandido"

function leer(): boolean {
  try {
    return window.localStorage.getItem(CLAVE) === "1"
  } catch {
    return false
  }
}

/**
 * Si el chat de escritorio se abre expandido. Se recuerda en este navegador: quien lo expandió
 * lo vuelve a encontrar así la próxima vez.
 */
export function useVistaExpandida() {
  // El asistente no se pinta en el servidor (espera la sesión), así que leer aquí no descuadra la hidratación.
  const [expandido, setExpandido] = useState(() => typeof window !== "undefined" && leer())

  const cambiar = useCallback((siguiente: boolean) => {
    setExpandido(siguiente)
    try {
      if (siguiente) window.localStorage.setItem(CLAVE, "1")
      else window.localStorage.removeItem(CLAVE)
    } catch {
      // Sin almacenamiento: vale solo para esta visita.
    }
  }, [])

  return [expandido, cambiar] as const
}
