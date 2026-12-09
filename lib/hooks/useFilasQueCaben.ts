"use client"

import { useEffect, useRef, useState } from "react"
import { MAIN_CONTENT_ID } from "@/lib/navigation"
import { DESKTOP_QUERY } from "@/lib/hooks/useMediaQuery"

/** Menos filas por página no conviene aunque la pantalla sea muy baja. */
const MINIMO_FILAS = 5

/**
 * Filas por página que caben en el alto visible de main, para que la tabla y su paginación
 * llenen la pantalla sin hacer scroll: más filas en pantallas altas, menos en laptops.
 * Devuelve el ref para la tarjeta que contiene la tabla y su paginación, y las filas.
 * Se mide con la fila más alta de la página: con filas de alto variable puede sobrar un poco, nunca
 * desbordarse. Se recalcula al cambiar el tamaño de la ventana, la barra lateral, la densidad o lo
 * que va arriba de la tabla (p. ej. una gráfica que termina de acomodarse y la empuja hacia abajo).
 * En el teléfono la página completa hace scroll: ahí se usa `respaldo`, el número fijo de siempre.
 */
export function useFilasQueCaben(respaldo: number) {
  const [tabla, setTabla] = useState<HTMLElement | null>(null)
  const [filas, setFilas] = useState(respaldo)
  // El alto de fila solo crece: si bajara al cambiar de página, el número de filas oscilaría.
  const altoMaximo = useRef(0)

  useEffect(() => {
    const main = document.getElementById(MAIN_CONTENT_ID)
    if (!tabla || !main) return
    const escritorio = window.matchMedia(DESKTOP_QUERY)

    const medir = () => {
      if (!escritorio.matches) { setFilas(respaldo); return }
      const cuerpo = tabla.querySelector("tbody")
      if (!cuerpo) return
      altoMaximo.current = Math.max(altoMaximo.current, ...Array.from(cuerpo.rows, fila => fila.offsetHeight))
      const altoFila = altoMaximo.current
      if (!altoFila) return
      // Lo que no son filas: encabezado de la tabla, paginación y bordes.
      const extra = tabla.offsetHeight - cuerpo.offsetHeight
      const inicio = tabla.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop
      const contenedor = main.firstElementChild
      const rellenoInferior = contenedor ? Number.parseFloat(getComputedStyle(contenedor).paddingBottom) || 0 : 0
      const libre = main.clientHeight - inicio - extra - rellenoInferior
      setFilas(Math.max(MINIMO_FILAS, Math.floor(libre / altoFila)))
    }

    medir()
    const observer = new ResizeObserver(medir)
    observer.observe(main)
    observer.observe(tabla)
    // Si algo arriba de la tabla cambia de alto, la tabla se mueve sin cambiar de tamaño.
    if (main.firstElementChild) observer.observe(main.firstElementChild)
    escritorio.addEventListener("change", medir)
    return () => {
      observer.disconnect()
      escritorio.removeEventListener("change", medir)
    }
  }, [tabla, respaldo])

  return [setTabla, filas] as const
}
