"use client"

import { useEffect, useId, useRef, useState, type CSSProperties } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { APP_TRANSITION_EXIT_MS, useAppReducedMotion } from "@/components/app-transition"
import { MOTION } from "@/lib/motion"
import { WorkspaceBackdrop } from "@/components/workspace-backdrop"
import { BRAND_SPLASH_ATTR, BRAND_SPLASH_KEY, BRAND_SPLASH_SEEN } from "@/lib/login/brand-splash"

/** Una vez armado, el logo queda completo este tiempo antes de salir. */
const SPLASH_HOLD_MS = 500
/** Con movimiento reducido el logo ya está completo: basta con reconocerlo. */
const SPLASH_REDUCED_MS = 900

const BLADES = Array.from({ length: 22 }, (_, i) => {
  const x = 110 + Math.floor(i / 2) * 23 + (i % 2) * 12
  const w = i % 2 === 0 ? 11 : 9
  return { i, points: `${x},93 ${x + w},93 ${x + w - 6},115 ${x - 6},115`, cyan: i % 2 === 0 }
})

/**
 * Bienvenida antes del login: el logo de ViñoPlastic se arma sobre el fondo de las pantallas de acceso
 * y se desvanece hacia el login. Una vez por sesión del navegador; tocar o cualquier tecla la salta.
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
      sessionStorage.setItem(BRAND_SPLASH_KEY, BRAND_SPLASH_SEEN)
    } catch {
      // Sin almacenamiento se vuelve a ver en cada carga completa.
    }
  }

  return (
    <AnimatePresence onExitComplete={markSeen}>
      {visible && (
        <motion.div
          key="brand-splash"
          ref={ref}
          data-layout="full"
          initial={false}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0 : APP_TRANSITION_EXIT_MS / 1000, ease: MOTION.easeOut }}
          className="brand-splash workspace-shell fixed inset-0 z-(--z-transicion) min-h-0 overflow-hidden select-none bg-card text-foreground"
        >
          <WorkspaceBackdrop className="h-full min-h-0 overflow-hidden">
            <div className="flex h-full min-h-0 items-center justify-center px-6">
              <BrandLogo className="w-full max-w-60 sm:max-w-72 lg:max-w-80" />
            </div>
          </WorkspaceBackdrop>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

const LOGO_FONT = "'Arial Black', var(--font-sans), sans-serif"

/** Logo de ViñoPlastic que se arma al montarse (clases brand-splash-* en globals.css). También lo usa Novedades. */
export function BrandLogo({ className }: { className?: string }) {
  // useId trae caracteres que no sirven dentro de url(#...).
  const id = `vp-logo-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
  const clipIno = `${id}-ino`
  const clipPlastic = `${id}-plastic`
  const navy = "var(--brand-logo-navy)"
  const red = "var(--brand-logo-red)"

  return (
    <svg
      role="img"
      aria-label="ViñoPlastic"
      viewBox="0 0 420 175"
      preserveAspectRatio="xMidYMid meet"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <defs>
        <clipPath id={clipIno}>
          <rect x="172" y="34" width="210" height="46" />
        </clipPath>
        <clipPath id={clipPlastic}>
          <rect x="12" y="80" width="398" height="82" />
        </clipPath>
      </defs>

      {/* Tolva de extrusión: forma la V. */}
      <g className="brand-splash-hopper">
        <path
          d="M 78 14 L 78 44 L 106 86 L 134 86 L 162 44 L 162 14"
          fill="none"
          stroke={navy}
          strokeWidth="11"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      <g clipPath={`url(#${clipIno})`}>
        <text
          x="176"
          y="74"
          className="brand-splash-ino"
          fill={navy}
          fontFamily={LOGO_FONT}
          fontWeight="900"
          fontSize="40"
          letterSpacing="2"
          textLength="155"
          lengthAdjust="spacingAndGlyphs"
        >
          IÑO
        </text>
      </g>

      {/* Tornillo helicoidal: eje y álabes alternados. */}
      <g>
        <rect x="104" y="101" width="268" height="6" rx="2" fill={navy} className="brand-splash-shaft" />
        {BLADES.map(blade => (
          <polygon
            key={blade.i}
            points={blade.points}
            fill={blade.cyan ? "var(--brand-logo-cyan)" : navy}
            className="brand-splash-blade"
            style={{ "--i": blade.i } as CSSProperties}
          />
        ))}
      </g>

      {/* Cilindro extrusor y boquilla. */}
      <g>
        <path
          className="brand-splash-barrel"
          d="M 106 87 L 86 87 L 86 121 L 376 121 L 376 87 L 134 87"
          fill="none"
          stroke={red}
          strokeWidth="4.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <g className="brand-splash-nozzle">
          <rect x="376" y="91" width="12" height="26" rx="1.5" fill="none" stroke={red} strokeWidth="4" />
          <path d="M 388 96 L 398 98 L 398 110 L 388 112" fill="none" stroke={red} strokeWidth="4" strokeLinejoin="round" />
        </g>
      </g>

      <g clipPath={`url(#${clipPlastic})`}>
        <g className="brand-splash-plastic">
          <text x="16" y="156" fill={navy} fontFamily={LOGO_FONT} fontWeight="900" fontSize="84">
            P
          </text>
          <text
            x="86"
            y="156"
            fill={navy}
            fontFamily={LOGO_FONT}
            fontWeight="900"
            fontSize="36"
            textLength="312"
            lengthAdjust="spacingAndGlyphs"
          >
            LASTIC
          </text>
        </g>
      </g>
    </svg>
  )
}
