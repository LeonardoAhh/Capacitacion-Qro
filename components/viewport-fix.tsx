"use client"

import { useEffect } from "react"

export function ViewportFix() {
  useEffect(() => {
    const setVh = () => {
      // Altura inicial del viewport (antes del teclado)
      document.documentElement.style.setProperty(
        "--initial-viewport-height",
        `${window.innerHeight}px`
      )
    }

    const setVisualVh = () => {
      const vv = window.visualViewport
      if (!vv) return
      const raiz = document.documentElement
      // Altura real visible (se reduce cuando aparece el teclado) y cuánto se desplazó, para que
      // una capa fija a pantalla completa (el asistente en el teléfono) quede justo sobre el teclado.
      raiz.style.setProperty("--visual-viewport-height", `${vv.height}px`)
      raiz.style.setProperty("--visual-viewport-offset-top", `${vv.offsetTop}px`)
      // Teclado abierto: la parte visible es bastante menor que la ventana.
      raiz.toggleAttribute("data-teclado", window.innerHeight - vv.height > 150)
    }

    // Inicializar ambas
    setVh()
    setVisualVh()

    // Actualizar en orientación y resize del viewport visual
    window.addEventListener("orientationchange", setVh)
    window.visualViewport?.addEventListener("resize", setVisualVh)
    window.visualViewport?.addEventListener("scroll", setVisualVh)

    return () => {
      window.removeEventListener("orientationchange", setVh)
      window.visualViewport?.removeEventListener("resize", setVisualVh)
      window.visualViewport?.removeEventListener("scroll", setVisualVh)
    }
  }, [])

  return null
}
