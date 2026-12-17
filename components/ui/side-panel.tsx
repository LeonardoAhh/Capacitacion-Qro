"use client"

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, motion, type Transition } from "framer-motion"
import { useAppReducedMotion } from "@/components/app-transition"
import { LG_QUERY, useMediaQuery } from "@/lib/hooks/useMediaQuery"
import { MOTION, SPRINGS } from "@/lib/motion"
import { congelarMain } from "@/lib/congelar-main"
import { ultimoCambio, useLugarPanel } from "@/lib/panel-derecho"

/**
 * Abrir y cerrar con la misma curva: si un panel reemplaza a otro, el ancho total no cambia. Misma
 * duración y curva que la barra lateral (--motion-layout-duration), que se cierra a la par al abrirlo.
 */
const ANCHO: Transition = { duration: MOTION.layout, ease: MOTION.easeOut }

/** Desde lg el panel cabe junto a main; debajo, la página quedaría demasiado angosta. */
export const SIDE_PANEL_QUERY = LG_QUERY

/**
 * Panel derecho del workspace (asistente y avisos). Dos formas con el mismo contenido:
 * - Escritorio (lg): panel a la derecha con el aspecto de la barra lateral. Se monta en el lugar
 *   que registra WorkspaceShell (lib/panel-derecho) y angosta main en lugar de taparlo. El encabezado
 *   mide lo mismo que el header y lleva la misma hairline inferior; el cuerpo es una bandeja hundida igual a main
 *   (borde, radio de panel, sombra interior y el mismo margen con la orilla).
 * - Teléfono y tablet: hoja a pantalla completa sobre el header: el encabezado sobre el fondo y el
 *   cuerpo en una hoja color tarjeta con las esquinas de arriba redondeadas. Mide lo visible de la
 *   pantalla, así un campo de texto queda sobre el teclado.
 * Escape lo cierra. El cuerpo no lleva relleno: cada contenido pone el suyo.
 */
export function SidePanel({ open, id, label, encabezado, onClose, children }: {
  open: boolean
  id: string
  /** Nombre de la región para lectores de pantalla. */
  label: string
  encabezado: ReactNode
  onClose: () => void
  children: ReactNode
}) {
  const lateral = useMediaQuery(SIDE_PANEL_QUERY)
  const lugar = useLugarPanel()
  const reduced = useAppReducedMotion()
  const internoRef = useRef<HTMLDivElement>(null)
  const soltarRef = useRef<(() => void) | null>(null)
  const previoRef = useRef(open)

  // Al abrir o cerrar en escritorio, header y main toman su ancho final de una vez (como con la
  // barra lateral): se recortan mientras el panel crece o se encoge, sin reacomodarse en cada cuadro.
  // Antes de pintar, para que no se vea ni un cuadro reacomodado.
  useLayoutEffect(() => {
    if (previoRef.current === open) return
    previoRef.current = open
    if (!lateral || !lugar) return
    // Un panel reemplaza a otro: uno crece mientras el otro se encoge con la misma curva, el ancho de main no cambia.
    const { de, a } = ultimoCambio()
    if (de && a) return
    const ancho = internoRef.current?.offsetWidth ?? 0
    // Primero el nuevo y luego se suelta el anterior: si se interrumpe a medias, main no se descongela en medio.
    const anterior = soltarRef.current
    soltarRef.current = congelarMain(open ? -ancho : ancho)
    anterior?.()
  }, [lateral, lugar, open])
  const soltar = () => {
    soltarRef.current?.()
    soltarRef.current = null
  }

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose() }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose, open])

  // En pantalla completa la página de atrás no se desplaza mientras está abierto.
  useEffect(() => {
    if (!open || lateral) return
    const raiz = document.documentElement
    const previo = raiz.style.overflow
    raiz.style.overflow = "hidden"
    return () => { raiz.style.overflow = previo }
  }, [open, lateral])

  // Región con nombre y no role="dialog": la regla global de [role="dialog"] (globals.css, sheets
  // y drawers) le quita el relleno inferior y el contenido quedaba pegado al borde.
  const region = { id, "aria-label": label }
  // Abrir con la curva del sistema, cerrar más rápido. Con movimiento reducido, solo fundidos.
  const entrada: Transition = { duration: MOTION.fast }
  const salida: Transition = { duration: MOTION.fast, ease: MOTION.easeIn }

  if (lateral) {
    if (!lugar) return null
    // AnimatePresence va dentro del portal: necesita al panel como hijo directo para animar la salida.
    // initial={false}: al cambiar de página el panel abierto aparece ya abierto en la nueva, sin crecer de nuevo.
    return createPortal(
      <AnimatePresence initial={false}>
      {/* El ancho se abre desde 0, como la barra lateral. Por dentro el ancho es fijo y va pegado a
          la orilla derecha: el contenido entra deslizándose con el borde, no se destapa ni se reacomoda. */}
      {open && <motion.aside
        key={id}
        {...region}
        initial={reduced ? { opacity: 0 } : { width: 0 }}
        animate={reduced ? { opacity: 1, transition: entrada } : { width: "auto", transition: ANCHO }}
        exit={reduced ? { opacity: 0, transition: salida } : { width: 0, transition: ANCHO }}
        onAnimationComplete={soltar}
        className="flex h-full min-h-0 flex-none justify-end overflow-hidden bg-sidebar text-sidebar-foreground print:hidden"
      >
        {/* Misma bandeja que header + main: encabezado y contenido dentro de una sola pieza. */}
        <div ref={internoRef} className="flex h-full min-h-0 w-(--assistant-panel-width) shrink-0 flex-col py-(--workspace-stage-gap) pr-(--workspace-stage-gap)">
          <div className="ui-bandeja flex min-h-0 flex-1 flex-col overflow-hidden text-foreground">
            <div className="flex h-(--workspace-header-height) shrink-0 items-center border-b border-border px-3 [&>*]:flex-1">{encabezado}</div>
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
          </div>
        </div>
      </motion.aside>}
      </AnimatePresence>,
      lugar,
    )
  }

  return (
    <AnimatePresence>
      {/* La hoja sube desde abajo al abrir y baja al cerrar, como los paneles del sistema. */}
      {open && <motion.section
        {...region}
        initial={reduced ? { opacity: 0 } : { y: "100%" }}
        animate={reduced ? { opacity: 1, transition: entrada } : { y: 0, transition: SPRINGS.sheet }}
        exit={reduced ? { opacity: 0, transition: salida } : { y: "100%", transition: { duration: MOTION.base, ease: MOTION.easeIn } }}
        // Alto y posición de la parte visible (viewport-fix): con el teclado abierto se encoge en
        // lugar de desplazar la página.
        style={{ top: "var(--visual-viewport-offset-top, 0px)", height: "var(--visual-viewport-height, 100dvh)" }}
        className="fixed inset-x-0 z-(--z-superpuesto) flex flex-col bg-background print:hidden"
      >
        <div className="shrink-0 pt-[max(0.5rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-2 pl-[max(0.75rem,env(safe-area-inset-left))]">
          {encabezado}
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-t-(--radius-card) border-x border-t bg-card pb-[env(safe-area-inset-bottom)] [html[data-teclado]_&]:pb-0">
          {children}
        </div>
      </motion.section>}
    </AnimatePresence>
  )
}
