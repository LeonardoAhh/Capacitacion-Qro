"use client"

import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { APP_TRANSITION_EXIT_MS, useAppReducedMotion } from "@/components/app-transition"
import { BrandLogo } from "@/components/brand-logo"
import LoginAccessButton from "@/components/login-access-button"
import LoginForm from "@/components/login-form"
import { Guirnalda, Nieve } from "@/components/navidad"
import { Card } from "@/components/ui/card"
import { WorkspaceBackdrop } from "@/components/workspace-backdrop"
import { hoyISO } from "@/lib/fechas"
import { DESKTOP_QUERY, useMediaQuery } from "@/lib/hooks/useMediaQuery"
import { LOGIN, loginStyles } from "@/lib/login/presentation"
import { MOTION, SPRINGS } from "@/lib/motion"
import { supabase } from "@/lib/supabase/client"
import { enTemporada, leerTemporadaNavidad } from "@/lib/temporada-navidad"
import { cn } from "@/lib/utils"

/** Pausa breve al terminar el armado para que el logo completo respire antes de asentarse. */
const ASENTAR_PAUSA_MS = 280

/**
 * Escena única de acceso:
 * 1. El logo de ViñoPlastic se arma centrado sobre el lienzo (tocar o teclear adelanta).
 * 2. Al terminar, el mismo logo se desliza con resorte M3 hacia la columna izquierda (escritorio)
 *    mientras entra el formulario a la derecha; en móvil aparece el botón Acceder debajo.
 */
export default function LoginShell() {
  const [asentado, setAsentado] = useState(false)
  const [saltado, setSaltado] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const reducedMotion = useAppReducedMotion()
  const split = useMediaQuery(DESKTOP_QUERY)
  const logoWrapRef = useRef<HTMLDivElement>(null)
  const yaAsentado = asentado || reducedMotion

  // En las fechas de Catálogos › Parámetros el acceso se ve navideño para todos; si no se pueden leer, se ve normal.
  const [navidad, setNavidad] = useState(false)
  useEffect(() => {
    let activo = true
    leerTemporadaNavidad(supabase)
      .then(({ inicio, fin }) => { if (activo) setNavidad(enTemporada(hoyISO(), inicio, fin)) })
      .catch(err => console.error("No se pudo leer la temporada navideña:", err))
    return () => { activo = false }
  }, [])

  useEffect(() => {
    if (yaAsentado) return
    let cancelled = false
    let timer: number | undefined
    let frame = 0

    const asentar = (conSalto: boolean) => {
      if (cancelled) return
      if (conSalto) setSaltado(true)
      setAsentado(true)
    }

    // Espera un cuadro tras hidratar para que el armado SVG no corra a ciegas mientras carga JS.
    frame = window.requestAnimationFrame(() => {
      const raiz = logoWrapRef.current
      if (cancelled || !raiz) return
      raiz.setAttribute("data-armando", "")
      const armado = raiz.getAnimations({ subtree: true }).map(a => a.finished)
      Promise.all(armado)
        .catch(() => undefined)
        .then(() => {
          if (!cancelled) timer = window.setTimeout(() => asentar(false), ASENTAR_PAUSA_MS)
        })
    })

    const skip = () => asentar(true)
    window.addEventListener("pointerdown", skip, { once: true })
    window.addEventListener("keydown", skip, { once: true })
    return () => {
      cancelled = true
      window.cancelAnimationFrame(frame)
      window.clearTimeout(timer)
      window.removeEventListener("pointerdown", skip)
      window.removeEventListener("keydown", skip)
    }
  }, [yaAsentado])

  return (
    <main data-layout="full" className={cn("workspace-shell overflow-x-hidden bg-card text-foreground md:overflow-hidden", navidad && "temporada-navidad")}>
      <WorkspaceBackdrop className="md:h-full md:min-h-0 md:overflow-hidden">
        <Nieve className="absolute inset-0 -z-10" />
        <div className={loginStyles.split}>
          {/* En móvil una vista a la vez (wait); divididas, logo y formulario conviven. */}
          <AnimatePresence mode={split ? "sync" : "wait"}>
            {(split || !showForm) && (
              <motion.section
                key="intro"
                aria-labelledby="login-intro-title"
                className={cn(loginStyles.promoRegion, !yaAsentado && "md:col-span-2")}
                initial={split ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={split ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: reducedMotion ? 0 : APP_TRANSITION_EXIT_MS / 1000, ease: MOTION.easeOut }}
              >
                <h1 id="login-intro-title" className="sr-only">{LOGIN.brandLineOne}</h1>
                {/* Ancho estable por breakpoint para que layout="position" deslice el SVG sin escalarlo. */}
                <motion.div
                  layout="position"
                  transition={reducedMotion ? { duration: 0 } : SPRINGS.sheet}
                  className="flex w-[min(100%,15rem)] flex-col items-center sm:w-72 lg:w-80 xl:w-96"
                >
                  {yaAsentado && (
                    <motion.div
                      initial={reducedMotion ? false : { opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: reducedMotion ? 0 : MOTION.layout, delay: reducedMotion ? 0 : 0.14, ease: MOTION.easeOut }}
                      className="w-full"
                    >
                      <Guirnalda className="mx-auto mb-8 w-full max-w-xs" />
                    </motion.div>
                  )}

                  <div ref={logoWrapRef} className="brand-splash w-full">
                    <BrandLogo quieto={saltado || yaAsentado} className="block w-full" />
                  </div>

                  {/* Solo en móvil: tras asentarse aparece el botón Acceder. */}
                  {yaAsentado && (
                    <motion.div
                      initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: reducedMotion ? 0 : MOTION.layout, delay: reducedMotion ? 0 : 0.08, ease: MOTION.easeOut }}
                      className="md:hidden"
                    >
                      <LoginAccessButton onContinue={() => setShowForm(true)} />
                    </motion.div>
                  )}
                </motion.div>
              </motion.section>
            )}

            {yaAsentado && (split || showForm) && (
              <motion.div
                key="form"
                className="h-full min-w-0"
                initial={reducedMotion ? { opacity: 0 } : split ? { opacity: 0, x: 20 } : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, x: 0, y: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                transition={{
                  duration: reducedMotion ? 0 : split ? MOTION.layout : APP_TRANSITION_EXIT_MS / 1000,
                  delay: !reducedMotion && split ? 0.12 : 0,
                  ease: MOTION.easeOut,
                }}
              >
                <section aria-label={LOGIN.pageTitle} className={loginStyles.formRegion}>
                  <Card className="my-auto w-full max-w-sm p-(--card-padding) transition-[opacity,transform] duration-(--motion-base-duration) ease-(--motion-ease-out) has-[form[data-status=success]]:-translate-y-2 has-[form[data-status=success]]:opacity-0">
                    {/* Divididas, el h1 es la marca; el título del formulario baja a h2. */}
                    <LoginForm titleAs={split ? "h2" : "h1"} />
                  </Card>
                </section>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </WorkspaceBackdrop>
    </main>
  )
}
