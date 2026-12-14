import { MAIN_CONTENT_ID } from "@/lib/navigation"

/** Margen por si el fin de la animación no llega (pestaña en segundo plano, animación cancelada). */
const FREEZE_FALLBACK_MS = 600

/**
 * Mientras una barra (la lateral o el panel derecho) cambia de ancho, el contenido del header y del
 * main toma de una vez su ancho final y solo se recorta (`[data-frozen]` en globals.css): los dos se
 * reacomodan una vez, no en cada cuadro. `delta` es cuánto cambia su ancho (negativo si se angostan).
 * Devuelve la función que los suelta; se suelta sola si no se llama a tiempo.
 */
export function congelarMain(delta: number, onRelease?: () => void): () => void {
  const root = document.documentElement
  if (!delta || root.classList.contains("reduce-motion") || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    onRelease?.()
    return () => {}
  }

  const main = document.getElementById(MAIN_CONTENT_ID)
  const panels = [main, main?.closest(".workspace-panel")?.querySelector<HTMLElement>(".workspace-header")]
    .filter((panel): panel is HTMLElement => panel instanceof HTMLElement && panel.offsetParent !== null)
  for (const panel of panels) {
    panel.style.setProperty("--frozen-width", `${panel.clientWidth + delta}px`)
    panel.dataset.frozen = "true"
  }

  let suelto = false
  const soltar = () => {
    if (suelto) return
    suelto = true
    window.clearTimeout(timer)
    for (const panel of panels) {
      delete panel.dataset.frozen
      panel.style.removeProperty("--frozen-width")
    }
    onRelease?.()
  }
  const timer = window.setTimeout(soltar, FREEZE_FALLBACK_MS)
  return soltar
}
