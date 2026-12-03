"use client"

import { createContext, useContext, useEffect, useRef } from "react"

/** Nivel dentro de la página que se suma a la ruta del header (apartado, detalle abierto…). */
export interface TrailCrumb {
  label: string
}

export interface TrailLevel {
  crumbs: readonly TrailCrumb[]
  /** Regresa al nivel anterior: el último nivel de arriba se vuelve clic (p. ej. "Cursos" cierra el detalle). */
  volver?: () => void
}

export type HeaderTrailSetter = (nivel: number, valor: TrailLevel | null) => void

/** Lo crea el Dashboard; la página registra sus niveles con useHeaderTrail. */
export const HeaderTrailContext = createContext<HeaderTrailSetter | null>(null)

/**
 * Suma niveles de la página a la ruta del header mientras el componente está montado. `nivel`
 * ordena: 1 para el apartado de una navegación interna (SectionNavLayout), 2 para lo que se abre
 * dentro de él (el detalle de un curso). Con `crumbs` vacío no suma nada.
 */
export function useHeaderTrail(nivel: number, crumbs: readonly TrailCrumb[], volver?: () => void) {
  const set = useContext(HeaderTrailContext)
  // `volver` cambia en cada render: se lee del ref para no volver a registrar el nivel.
  const volverRef = useRef(volver)
  useEffect(() => { volverRef.current = volver })
  const clave = crumbs.map(crumb => crumb.label).join("\u0000")
  const conVolver = Boolean(volver)

  useEffect(() => {
    if (!set) return
    if (!clave) { set(nivel, null); return }
    set(nivel, {
      crumbs: clave.split("\u0000").map(label => ({ label })),
      volver: conVolver ? () => volverRef.current?.() : undefined,
    })
    return () => set(nivel, null)
  }, [set, nivel, clave, conVolver])
}
