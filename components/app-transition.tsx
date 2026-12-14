"use client"

import { motion, MotionConfig, useIsPresent, useReducedMotion } from "framer-motion"
import { useTheme } from "@/components/theme-context"
import { WorkspaceBackdrop } from "@/components/workspace-backdrop"
import { cn } from "@/lib/utils"
import { MOTION } from "@/lib/motion"

export const APP_TRANSITION_MIN_MS = 600
export const APP_TRANSITION_EXIT_MS = 220
const APP_MARK_MASK = "url('/icons/icon.svg') center / contain no-repeat"

interface AppTransitionProps {
  message: string
  mode?: "page" | "overlay"
  leaving?: boolean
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
 * Pantalla de carga entre login y workspace. El fondo
 * queda fijo para dar continuidad; solo el mensaje entra y, con `leaving`,
 * sale antes de navegar. Como capa (cerrar sesión) aparece y se va con fundido.
 */
export function AppTransition({
  message,
  mode = "page",
  leaving = false,
}: AppTransitionProps) {
  const reducedMotion = useAppReducedMotion()
  const isPresent = useIsPresent()
  const isOverlay = mode === "overlay"
  const transition = { duration: reducedMotion ? 0 : APP_TRANSITION_EXIT_MS / 1000, ease: MOTION.easeOut }

  return (
    <motion.div
      role="status"
      aria-live="polite"
      aria-busy="true"
      data-layout="full"
      initial={isOverlay ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={transition}
      // En View Transitions el navegador sube `workspace-header` al top layer por encima de cualquier z-index DOM.
      style={isOverlay && isPresent ? { viewTransitionName: "app-transition" } : undefined}
      className={
        isOverlay
          ? "workspace-shell fixed inset-0 z-(--z-transicion) min-h-0 overflow-hidden select-none bg-card text-foreground"
          : "workspace-shell overflow-hidden bg-card text-foreground"
      }
    >
      <WorkspaceBackdrop className={isOverlay ? "h-full min-h-0 overflow-hidden" : "min-h-dvh overflow-hidden md:h-full md:min-h-0"}>
        <div
          className={
            isOverlay
              ? "flex h-full min-h-0 items-center justify-center px-6 text-center"
              : "flex min-h-dvh items-center justify-center px-6 text-center md:h-full md:min-h-0"
          }
        >
          <motion.span
            className="inline-block text-heading-md text-foreground sm:text-heading-xl"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={leaving ? (reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }) : { opacity: 1, y: 0 }}
            exit={isOverlay ? (reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }) : undefined}
            transition={transition}
          >
            {message}
          </motion.span>
        </div>
      </WorkspaceBackdrop>
    </motion.div>
  )
}
