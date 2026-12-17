"use client"

import type { Ref } from "react"
import { motion, MotionConfig, useIsPresent, useReducedMotion } from "framer-motion"
import { BrandLogo } from "@/components/brand-logo"
import { useTheme } from "@/components/theme-context"
import { WorkspaceBackdrop } from "@/components/workspace-backdrop"
import { cn } from "@/lib/utils"
import { MOTION } from "@/lib/motion"

export const APP_TRANSITION_EXIT_MS = 220
const APP_MARK_MASK = "url('/icons/icon.svg') center / contain no-repeat"

interface AppTransitionProps {
  /** Qué está pasando, debajo del logo. Sin mensaje (bienvenida) solo queda el logo. */
  message?: string
  mode?: "page" | "overlay"
  leaving?: boolean
  /** Bienvenida antes del login (BrandSplash): el logo se arma y la capa no entra con fundido. */
  splash?: boolean
  ref?: Ref<HTMLDivElement>
}

export function useAppReducedMotion() {
  const systemReducedMotion = useReducedMotion() ?? false
  const { reducedMotion } = useTheme()
  return systemReducedMotion || reducedMotion
}

/**
 * "Reducir movimiento" (sistema o Apariencia) también para framer-motion: la regla global de CSS no
 * alcanza a sus animaciones en JS. Con "always" quita desplazamientos y layout y deja los desvanecidos.
 */
export function AppMotionConfig({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion={useAppReducedMotion() ? "always" : "never"}>{children}</MotionConfig>
}

export function AppMark({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("block bg-foreground", className)}
      style={{ mask: APP_MARK_MASK, WebkitMask: APP_MARK_MASK }}
    />
  )
}

/**
 * La única pantalla de carga: el logo de ViñoPlastic sobre la hoja de dibujo y, debajo, qué está
 * pasando. Logo y fondo quedan fijos para dar continuidad; solo el mensaje entra y, con `leaving`,
 * sale antes de navegar. Como capa (cerrar sesión, bienvenida) se va con fundido. En la bienvenida
 * (`splash`) el logo se arma; en las demás aparece ya armado.
 */
export function AppTransition({
  message,
  mode = "page",
  leaving = false,
  splash = false,
  ref,
}: AppTransitionProps) {
  const reducedMotion = useAppReducedMotion()
  const isPresent = useIsPresent()
  const isOverlay = mode === "overlay"
  const transition = { duration: reducedMotion ? 0 : APP_TRANSITION_EXIT_MS / 1000, ease: MOTION.easeOut }

  return (
    <motion.div
      ref={ref}
      role={message ? "status" : undefined}
      aria-live={message ? "polite" : undefined}
      aria-busy={message ? true : undefined}
      data-layout="full"
      initial={isOverlay && !splash ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={transition}
      // En View Transitions el navegador sube `workspace-header` al top layer por encima de cualquier z-index DOM.
      style={isOverlay && isPresent ? { viewTransitionName: "app-transition" } : undefined}
      className={cn(
        splash && "brand-splash",
        isOverlay
          ? "workspace-shell fixed inset-0 z-(--z-transicion) min-h-0 overflow-hidden select-none bg-card text-foreground"
          : "workspace-shell overflow-hidden bg-card text-foreground",
      )}
    >
      <WorkspaceBackdrop className={isOverlay ? "h-full min-h-0 overflow-hidden" : "min-h-dvh overflow-hidden md:h-full md:min-h-0"}>
        <div
          className={
            isOverlay
              ? "flex h-full min-h-0 flex-col items-center justify-center gap-4 px-6 text-center"
              : "flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center md:h-full md:min-h-0"
          }
        >
          <BrandLogo quieto={!splash} className="w-full max-w-60 sm:max-w-72 lg:max-w-80" />
          {message && <motion.span
            className="inline-block text-body-md text-muted-foreground"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={leaving ? (reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }) : { opacity: 1, y: 0 }}
            exit={isOverlay ? (reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }) : undefined}
            transition={transition}
          >
            {message}
          </motion.span>}
        </div>
      </WorkspaceBackdrop>
    </motion.div>
  )
}
