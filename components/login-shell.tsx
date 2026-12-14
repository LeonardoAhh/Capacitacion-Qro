"use client"

import { useEffect, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { APP_TRANSITION_EXIT_MS, useAppReducedMotion } from "@/components/app-transition"
import { MOTION } from "@/lib/motion"
import LoginForm from "@/components/login-form"
import LoginPromoPanel from "@/components/login-promo-panel"
import { WorkspaceBackdrop } from "@/components/workspace-backdrop"
import { BrandSplash } from "@/components/brand-splash"
import { Card } from "@/components/ui/card"
import { DESKTOP_QUERY, useMediaQuery } from "@/lib/hooks/useMediaQuery"
import { LOGIN, loginStyles } from "@/lib/login/presentation"
import { Nieve } from "@/components/navidad"
import { hoyISO } from "@/lib/fechas"
import { supabase } from "@/lib/supabase/client"
import { enTemporada, leerTemporadaNavidad } from "@/lib/temporada-navidad"
import { cn } from "@/lib/utils"

/**
 * Móvil: la presentación y, al tocar Acceder, el formulario en su lugar.
 * Tablet y escritorio: una sola vista, presentación a la izquierda y formulario a la derecha.
 */
export default function LoginShell() {
  const [showForm, setShowForm] = useState(false)
  const reducedMotion = useAppReducedMotion()
  const split = useMediaQuery(DESKTOP_QUERY)
  // En las fechas de Catálogos › Parámetros el acceso se ve navideño para todos; si no se pueden leer, se ve normal.
  const [navidad, setNavidad] = useState(false)
  useEffect(() => {
    let activo = true
    leerTemporadaNavidad(supabase)
      .then(({ inicio, fin }) => { if (activo) setNavidad(enTemporada(hoyISO(), inicio, fin)) })
      .catch(err => console.error("No se pudo leer la temporada navideña:", err))
    return () => { activo = false }
  }, [])
  const motionProps = {
    className: "h-full min-w-0",
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -8 },
    transition: { duration: reducedMotion ? 0 : APP_TRANSITION_EXIT_MS / 1000, ease: MOTION.easeOut },
  }

  return (
    <main data-layout="full" className={cn("workspace-shell overflow-x-hidden bg-card text-foreground md:overflow-hidden", navidad && "temporada-navidad")}>
      <WorkspaceBackdrop className="md:h-full md:min-h-0 md:overflow-hidden">
        <Nieve className="absolute inset-0 -z-10" />
        <div className={loginStyles.split}>
          {/* En móvil una vista a la vez (wait); divididas, las dos conviven. */}
          <AnimatePresence mode={split ? "sync" : "wait"}>
            {(split || !showForm) && (
              <motion.div key="intro" {...motionProps}>
                <LoginPromoPanel onContinue={() => setShowForm(true)} />
              </motion.div>
            )}
            {(split || showForm) && (
              <motion.div key="form" {...motionProps}>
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
      <BrandSplash />
    </main>
  )
}
