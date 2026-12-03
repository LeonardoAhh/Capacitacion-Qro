"use client"

import { useCallback, useEffect, useSyncExternalStore } from "react"

const STORAGE_KEY = "workspace-sidebar-group-open"

const listeners = new Set<() => void>()
// Sin almacenamiento (modo privado, cuota llena) el estado sigue en memoria.
let memoria = ""
let storageAvailable = true

function getSnapshot(): string {
  if (!storageAvailable) return memoria
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? ""
  } catch {
    storageAvailable = false
    return memoria
  }
}

function getServerSnapshot(): string {
  return ""
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener("storage", listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", listener)
  }
}

function write(next: string) {
  memoria = next
  if (storageAvailable) {
    try {
      window.localStorage.setItem(STORAGE_KEY, next)
    } catch (error) {
      storageAvailable = false
      console.error("No se pudo guardar el grupo abierto del menú.", error)
    }
  }
  listeners.forEach(listener => listener())
}

/**
 * Grupo abierto del menú lateral: solo uno a la vez, para que la barra no haga scroll. Al entrar a
 * una ruta se abre su grupo (y se cierra el anterior); abrir otro grupo a mano cierra el que estaba,
 * aunque sea el de la página actual. "" = todos cerrados.
 */
export function useOpenNavGroup(activeGroup: string | undefined) {
  const open = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  useEffect(() => {
    if (activeGroup && getSnapshot() !== activeGroup) write(activeGroup)
  }, [activeGroup])

  const setOpen = useCallback((next: string) => write(next), [])

  return [open, setOpen] as const
}
