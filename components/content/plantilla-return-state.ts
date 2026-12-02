"use client"

import { useEffect, useState } from "react"
import type { Filter } from "@/components/ui/filter-token-bar"
import { useLecturaNavegador } from "@/lib/hooks/useLecturaNavegador"

/** Lo que una tabla de Plantilla conserva al abrir una página de detalle y regresar. */
export interface VistaPlantilla {
  search: string
  filters: Filter[]
  page: number
}

interface VistaGuardada extends VistaPlantilla {
  mainScrollTop: number
  windowScrollY: number
}

function isFilter(value: unknown): value is Filter {
  if (typeof value !== "object" || value === null) return false
  const filter = value as Record<string, unknown>
  return typeof filter.id === "string" &&
    typeof filter.field === "string" &&
    typeof filter.operator === "string" &&
    Array.isArray(filter.values) &&
    filter.values.every(item => typeof item === "string") &&
    (filter.locked === undefined || typeof filter.locked === "boolean") &&
    (filter.readOnly === undefined || typeof filter.readOnly === "boolean")
}

function leerVista(raw: string): VistaGuardada | null {
  try {
    const value: unknown = JSON.parse(raw)
    if (typeof value !== "object" || value === null) return null
    const state = value as Record<string, unknown>
    if (
      typeof state.search !== "string" ||
      !Array.isArray(state.filters) ||
      !state.filters.every(isFilter) ||
      typeof state.page !== "number" ||
      !Number.isInteger(state.page) ||
      state.page < 1 ||
      typeof state.mainScrollTop !== "number" ||
      typeof state.windowScrollY !== "number"
    ) return null
    return {
      search: state.search,
      filters: state.filters,
      page: state.page,
      mainScrollTop: state.mainScrollTop,
      windowScrollY: state.windowScrollY,
    }
  } catch {
    return null
  }
}

/**
 * Búsqueda, filtros, página y scroll de una tabla de Plantilla al ir a un detalle y volver.
 * Devuelve `guardar`, que se llama justo antes de navegar. Al volver, `aplicar` recibe la vista
 * en el render (una vez por estado guardado) y el scroll se repone cuando `listo` (datos cargados).
 */
export function useRegresoPlantilla(key: string, listo: boolean, aplicar: (vista: VistaPlantilla) => void) {
  const raw = useLecturaNavegador(() => {
    try { return sessionStorage.getItem(key) } catch { return null }
  }, null)
  const [aplicado, setAplicado] = useState<string | null>(null)
  const [scroll, setScroll] = useState<{ main: number; window: number } | null>(null)

  if (raw && raw !== aplicado) {
    setAplicado(raw)
    const vista = leerVista(raw)
    if (vista) {
      aplicar(vista)
      setScroll({ main: vista.mainScrollTop, window: vista.windowScrollY })
    }
  }

  useEffect(() => {
    if (!aplicado) return
    try { sessionStorage.removeItem(key) } catch { /* no disponible */ }
  }, [aplicado, key])

  useEffect(() => {
    if (!scroll || !listo) return
    const frame = requestAnimationFrame(() => {
      const main = document.querySelector<HTMLElement>(".workspace-main")
      if (main) main.scrollTop = scroll.main
      window.scrollTo(0, scroll.window)
      setScroll(null)
    })
    return () => cancelAnimationFrame(frame)
  }, [listo, scroll])

  return (vista: VistaPlantilla) => {
    try {
      sessionStorage.setItem(key, JSON.stringify({
        ...vista,
        mainScrollTop: document.querySelector<HTMLElement>(".workspace-main")?.scrollTop ?? 0,
        windowScrollY: window.scrollY,
      } satisfies VistaGuardada))
    } catch { /* sin almacenamiento: vuelve a la vista inicial */ }
  }
}
