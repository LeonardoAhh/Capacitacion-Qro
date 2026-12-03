"use client"

import { useCallback, useEffect, useSyncExternalStore } from "react"
import { useAppUpdate } from "@/lib/hooks/useAppUpdate"
import { VERSION_APP, leerVersionPublicada } from "@/lib/version-app"

/** Cada cuánto se vuelve a preguntar la versión publicada mientras la pestaña está a la vista. */
const REVISAR_MS = 10 * 60_000

// Una sola lectura compartida: la barra de escritorio y la del teléfono no la repiten.
let publicada = ""
let revisadaEn = 0
let enCurso: Promise<void> | null = null
const oyentes = new Set<() => void>()

function revisar(): Promise<void> {
  if (enCurso) return enCurso
  enCurso = leerVersionPublicada()
    .then(version => {
      revisadaEn = Date.now()
      if (version && version !== publicada) {
        publicada = version
        oyentes.forEach(avisar => avisar())
      }
    })
    .finally(() => { enCurso = null })
  return enCurso
}

const suscribir = (avisar: () => void) => { oyentes.add(avisar); return () => { oyentes.delete(avisar) } }
const leer = () => publicada

function fijarPublicada(version: string) {
  publicada = version
  oyentes.forEach(avisar => avisar())
}

// Solo en desarrollo, desde la consola (F12), como __previewUpdateBanner del toast:
//   __previewVersionNueva()  → finge que hay una versión publicada más nueva (tarjeta de la barra)
//   __ocultarVersionNueva()  → vuelve a la versión de esta sesión
if (process.env.NODE_ENV === "development" && typeof window !== "undefined") {
  const consola = window as Window & { __previewVersionNueva?: () => void; __ocultarVersionNueva?: () => void }
  consola.__previewVersionNueva = () => fijarPublicada(`vista-previa-${Date.now()}`)
  consola.__ocultarVersionNueva = () => fijarPublicada(VERSION_APP)
}

/**
 * ¿Esta sesión tiene la versión publicada? Está desactualizada si el navegador ya descargó una
 * versión nueva (Service Worker en espera) o si sw.js publicado trae otra marca que la de esta
 * sesión. `actualizar` busca la versión nueva y recarga.
 */
export function useVersionAlDia() {
  const { status, applyUpdate } = useAppUpdate()
  const versionPublicada = useSyncExternalStore(suscribir, leer, () => "")

  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === "visible" && Date.now() - revisadaEn > REVISAR_MS) void revisar()
    }
    if (Date.now() - revisadaEn > REVISAR_MS) void revisar()
    const intervalo = window.setInterval(alVolver, REVISAR_MS)
    document.addEventListener("visibilitychange", alVolver)
    return () => {
      window.clearInterval(intervalo)
      document.removeEventListener("visibilitychange", alVolver)
    }
  }, [])

  const desactualizada = status === "available"
    || (Boolean(VERSION_APP) && Boolean(versionPublicada) && versionPublicada !== VERSION_APP)

  // Pide al navegador la versión nueva antes de recargar: si el Service Worker aún no la bajó,
  // una recarga simple volvería a mostrar la anterior.
  const actualizar = useCallback(async () => {
    try {
      await (await navigator.serviceWorker?.getRegistration())?.update()
    } catch {
      // Sin conexión o sin Service Worker: applyUpdate recarga igual.
    }
    applyUpdate()
  }, [applyUpdate])

  return { desactualizada, actualizando: status === "applying", actualizar }
}
