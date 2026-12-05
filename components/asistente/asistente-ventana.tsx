"use client"

import type { CSSProperties, ReactNode, Ref } from "react"
import { createPortal } from "react-dom"
import { motion, type Transition } from "framer-motion"
import { useAppReducedMotion } from "@/components/app-transition"
import { CircleAlert, RotateCcw } from "lucide-react"
import { Card } from "@/components/ui/card"
import { WorkspaceContainer } from "@/components/ui/workspace-container"
import { cn } from "@/lib/utils"
import { AccionMensaje } from "./asistente-acciones"

/**
 * Marco del chat abierto. Tres formas con el mismo contenido:
 * - Teléfono: pantalla completa sobre el header, en forma de hoja: la barra (cerrar y nueva
 *   consulta) sobre el fondo y la conversación en una hoja de color tarjeta con las esquinas de
 *   arriba redondeadas. Mide lo visible de la pantalla, así el campo queda sobre el teclado y la
 *   barra no se sale.
 * - Escritorio: ventana flotante que se puede mover.
 * - Escritorio expandido: ocupa main dentro del contenedor de 96rem, con header y barra lateral
 *   a la vista; la conversación queda en una columna de lectura (--assistant-thread-width).
 */
export function AsistenteVentana({
  nombre,
  movil,
  escenario,
  panelRef,
  posicion,
  arrastrando,
  encabezado,
  error,
  onReintentar,
  composer,
  children,
}: {
  nombre: string
  movil: boolean
  /** Área de main donde se monta la vista expandida; null para la ventana flotante. */
  escenario: HTMLElement | null
  panelRef: Ref<HTMLElement>
  posicion: CSSProperties | undefined
  arrastrando: boolean
  encabezado: ReactNode
  error: string | null
  /** Si la pregunta quedó sin respuesta, el aviso ofrece volver a intentarlo. */
  onReintentar?: () => void
  composer: ReactNode
  children: ReactNode
}) {
  // Un fallo es una línea discreta sobre el campo: ícono pequeño, la frase y Reintentar.
  const aviso = error && (
    <div role="alert" className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 pt-2 text-body-sm text-foreground">
      <CircleAlert aria-hidden="true" className="size-3.5 shrink-0 text-destructive" />
      <span className="min-w-0">{error}</span>
      {onReintentar && (
        <AccionMensaje onClick={onReintentar} className="-ml-0.5 text-foreground">
          <RotateCcw className="size-3.5" aria-hidden="true" />
          <span>Reintentar</span>
        </AccionMensaje>
      )}
    </div>
  )

  // Región con nombre y no role="dialog": la regla global de [role="dialog"] (globals.css, sheets
  // y drawers) le quita el relleno inferior y el campo de escribir quedaba pegado al borde.
  const region = { "aria-label": nombre }

  // Entradas y salidas (las corre AnimatePresence en asistente-flotante): abrir con la curva elástica
  // del sistema (200 ms), cerrar más rápido (150 ms). Con movimiento reducido, solo fundidos.
  const reduced = useAppReducedMotion()
  const entrada: Transition = reduced ? { duration: 0.15 } : { type: "spring", stiffness: 420, damping: 34, mass: 0.8 }
  const salida: Transition = { duration: 0.15, ease: [0.4, 0, 1, 1] }

  // Mismo marco que los indicadores de Inicio (ExpandablePanel "band"): franja gris con el nombre y
  // los botones, y la conversación en una tarjeta interior. p-4 deja lugar a la sombra del campo.
  const franja = <div className="shrink-0 py-1 pl-2.5 pr-0.5 [&>header]:pb-0">{encabezado}</div>

  if (escenario) {
    return createPortal(
      // Cubre main y entra con fundido y una escala mínima; al volver a la ventana sale igual.
      <motion.div
        initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.985 }}
        animate={{ opacity: 1, scale: 1, transition: entrada }}
        exit={reduced ? { opacity: 0, transition: salida } : { opacity: 0, scale: 0.985, transition: salida }}
        className="absolute inset-0 z-(--z-flotante) flex min-h-0 flex-col bg-background print:hidden"
      >
        <WorkspaceContainer className="flex min-h-0 flex-1 flex-col py-(--workspace-content-padding-y)">
          <section {...region} className="flex min-h-0 flex-1 flex-col rounded-xl border border-border bg-muted p-1.5">
            {franja}
            <Card className="flex min-h-0 flex-1 flex-col overflow-hidden p-4">
              <div className="mx-auto flex min-h-0 w-full max-w-(--assistant-thread-width) flex-1 flex-col">
                {children}
                {aviso}
                {composer}
              </div>
            </Card>
          </section>
        </WorkspaceContainer>
      </motion.div>,
      escenario,
    )
  }

  if (movil) {
    return (
      // La hoja sube desde abajo al abrir y baja al cerrar, como los paneles del sistema.
      <motion.section
        {...region}
        initial={reduced ? { opacity: 0 } : { y: "100%" }}
        animate={reduced ? { opacity: 1, transition: entrada } : { y: 0, transition: { type: "spring", stiffness: 380, damping: 38 } }}
        exit={reduced ? { opacity: 0, transition: salida } : { y: "100%", transition: { duration: 0.2, ease: [0.4, 0, 1, 1] } }}
        // Alto y posición de la parte visible (viewport-fix): con el teclado abierto se encoge en
        // lugar de desplazar la página.
        style={{ top: "var(--visual-viewport-offset-top, 0px)", height: "var(--visual-viewport-height, 100dvh)" }}
        className="fixed inset-x-0 z-50 flex flex-col bg-background print:hidden"
      >
        <div className="shrink-0 pt-[max(0.5rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-2 pl-[max(0.75rem,env(safe-area-inset-left))]">
          {encabezado}
        </div>
        <div className="flex min-h-0 flex-1 flex-col rounded-t-(--radius-card) border-x border-t bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] [html[data-teclado]_&]:pb-2">
          {children}
          {aviso}
          {composer}
        </div>
      </motion.section>
    )
  }

  return (
    <motion.section
      ref={panelRef}
      {...region}
      // Crece desde la esquina del lado donde está (movida a la izquierda, desde abajo a la izquierda);
      // escala corta: con el alto de main, una grande se ve como salto.
      style={{ ...posicion, transformOrigin: typeof posicion?.left === "number" && posicion.left < window.innerWidth / 2 ? "bottom left" : "bottom right" }}
      initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0, transition: entrada }}
      exit={reduced ? { opacity: 0, transition: salida } : { opacity: 0, scale: 0.96, y: 8, transition: salida }}
      className={cn(
        // Escritorio: ventana flotante que se puede mover.
        "fixed z-50 flex h-(--assistant-panel-height) w-(--assistant-panel-width) flex-col overflow-hidden rounded-2xl border border-border bg-muted p-1.5 shadow-(--floating-shadow) print:hidden",
        !posicion && "bottom-(--notice-edge) right-(--notice-edge)",
        arrastrando && "select-none",
      )}
    >
      {franja}
      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl p-4">
        {children}
        {aviso}
        {composer}
      </Card>
    </motion.section>
  )
}
