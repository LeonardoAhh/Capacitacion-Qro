"use client"

import { useEffect, useRef, useState } from "react"
import { AnimatePresence } from "framer-motion"
import { AppTransition, useAppReducedMotion } from "@/components/app-transition"
import { BRAND_SPLASH_ATTR, BRAND_SPLASH_KEY, BRAND_SPLASH_SEEN } from "@/lib/login/brand-splash"

/** Una vez armado, el logo queda completo este tiempo antes de salir. */
const SPLASH_HOLD_MS = 500
/** Con movimiento reducido el logo ya está completo: basta con reconocerlo. */
const SPLASH_REDUCED_MS = 900

/**
 * Bienvenida antes del login: la misma pantalla de carga (AppTransition), sin mensaje y con el logo
 * armándose; se desvanece hacia el login. Una vez por dispositivo; tocar o cualquier tecla la salta.
 */
export function BrandSplash() {
  const [visible, setVisible] = useState(true)
  const reducedMotion = useAppReducedMotion()
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Ya vista: el CSS la deja en display: none y no hace falta desmontarla.
    if (document.documentElement.getAttribute(BRAND_SPLASH_ATTR) === BRAND_SPLASH_SEEN) return
    let cancelled = false
    let timer: number | undefined
    let frame = 0
    const hide = () => {
      if (!cancelled) setVisible(false)
    }
    // El armado espera en pausa (globals.css) hasta que la página ya hidrató y pintó un cuadro: el SVG
    // se anima en el hilo principal y, si arrancara mientras carga el JavaScript, su reloj seguiría
    // corriendo sin pintar y el logo aparecería ya armado o a medias justo antes de irse.
    frame = window.requestAnimationFrame(() => {
      const raiz = ref.current
      if (cancelled || !raiz) return
      raiz.setAttribute("data-armando", "")
      const armado = raiz.getAnimations({ subtree: true }).map(a => a.finished)
      Promise.all(armado)
        .catch(() => undefined)
        .then(() => {
          if (!cancelled) timer = window.setTimeout(hide, reducedMotion ? SPLASH_REDUCED_MS : SPLASH_HOLD_MS)
        })
    })
    window.addEventListener("pointerdown", hide, { once: true })
    window.addEventListener("keydown", hide, { once: true })
    return () => {
      cancelled = true
      window.cancelAnimationFrame(frame)
      window.clearTimeout(timer)
      window.removeEventListener("pointerdown", hide)
      window.removeEventListener("keydown", hide)
    }
  }, [reducedMotion])

  // Se marca como vista al terminar de salir, no al empezar: si el service worker recarga la página
  // en la primera visita, la bienvenida vuelve a mostrarse completa. Marcar <html> evita que se
  // repita al volver a /login dentro de la app (cerrar sesión).
  const markSeen = () => {
    document.documentElement.setAttribute(BRAND_SPLASH_ATTR, BRAND_SPLASH_SEEN)
    try {
      localStorage.setItem(BRAND_SPLASH_KEY, BRAND_SPLASH_SEEN)
    } catch {
      // Sin almacenamiento se vuelve a ver en cada carga completa.
    }
  }

  return (
    <AnimatePresence onExitComplete={markSeen}>
      {visible && <AppTransition key="brand-splash" ref={ref} mode="overlay" splash />}
    </AnimatePresence>
  )
}
