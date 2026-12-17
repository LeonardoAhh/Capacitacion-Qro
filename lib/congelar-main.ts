import { MAIN_CONTENT_ID } from "@/lib/navigation"
import { REDUCED_MOTION_QUERY } from "@/lib/hooks/useMediaQuery"

/** Margen por si el fin de la animación no llega (pestaña en segundo plano, animación cancelada). */
const FREEZE_FALLBACK_MS = 600

/** Barras animándose a la vez (abrir el panel derecho cierra la lateral): comparten un solo congelado. */
let grupo: { panels: HTMLElement[]; pendientes: number } | null = null

/**
 * Mientras una barra (la lateral o el panel derecho) cambia de ancho, el contenido del header y del
 * main toma de una vez su ancho final y solo se recorta (`[data-frozen]` en globals.css): los dos se
 * reacomodan una vez, no en cada cuadro. `delta` es cuánto cambia su ancho (negativo si se angostan).
 * Si otra barra ya los congeló, el delta se suma y se sueltan cuando terminan todas.
 * Devuelve la función que suelta esta barra; se suelta sola si no se llama a tiempo.
 */
export function congelarMain(delta: number, onRelease?: () => void): () => void {
  const root = document.documentElement
  if (!delta || root.classList.contains("reduce-motion") || window.matchMedia(REDUCED_MOTION_QUERY).matches) {
    onRelease?.()
    return () => {}
  }

  if (grupo) {
    for (const panel of grupo.panels) {
      const actual = parseFloat(panel.style.getPropertyValue("--frozen-width")) || panel.clientWidth
      panel.style.setProperty("--frozen-width", `${actual + delta}px`)
    }
  } else {
    const main = document.getElementById(MAIN_CONTENT_ID)
    const panels = [main, main?.closest(".workspace-panel")?.querySelector<HTMLElement>(".workspace-header")]
      .filter((panel): panel is HTMLElement => panel instanceof HTMLElement && panel.offsetParent !== null)
    for (const panel of panels) {
      panel.style.setProperty("--frozen-width", `${panel.clientWidth + delta}px`)
      panel.dataset.frozen = "true"
    }
    grupo = { panels, pendientes: 0 }
  }
  const mio = grupo
  mio.pendientes += 1

  let suelto = false
  const soltar = () => {
    if (suelto) return
    suelto = true
    window.clearTimeout(timer)
    onRelease?.()
    mio.pendientes -= 1
    if (mio.pendientes > 0 || grupo !== mio) return
    for (const panel of mio.panels) {
      delete panel.dataset.frozen
      panel.style.removeProperty("--frozen-width")
    }
    grupo = null
  }
  const timer = window.setTimeout(soltar, FREEZE_FALLBACK_MS)
  return soltar
}
