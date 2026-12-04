"use client"

import type { CSSProperties, HTMLAttributes, ReactNode, Ref } from "react"
import { createPortal } from "react-dom"
import { BadgeAlert } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { WorkspaceContainer } from "@/components/ui/workspace-container"
import { cn } from "@/lib/utils"

/**
 * Marco del chat abierto. Tres formas con el mismo contenido:
 * - Teléfono: pantalla completa sobre el header; se sale con la X.
 * - Escritorio: ventana flotante que se puede mover.
 * - Escritorio expandido: ocupa main dentro del contenedor de 96rem, con header y barra lateral
 *   a la vista; la conversación queda en una columna de lectura (--assistant-thread-width).
 */
export function AsistenteVentana({
  nombre,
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
  const aviso = error && (
    <div className="shrink-0 pt-2">
      <Alert variant="destructive">
        <BadgeAlert aria-hidden="true" className="size-4" />
        <AlertDescription className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span>{error}</span>
          {onReintentar && (
            <Button type="button" size="sm" variant="outline" onClick={onReintentar}>Reintentar</Button>
          )}
        </AlertDescription>
      </Alert>
    </div>
  )

  // Región con nombre y no role="dialog": la regla global de [role="dialog"] (globals.css, sheets
  // y drawers) le quita el relleno inferior y el campo de escribir quedaba pegado al borde.
  const region: HTMLAttributes<HTMLElement> = { "aria-label": nombre }

  if (escenario) {
    return createPortal(
      // Cubre main con el fondo del tema y entra como una página más (page-enter).
      <div className="page-enter absolute inset-0 z-(--z-flotante) flex min-h-0 flex-col bg-background print:hidden">
        <WorkspaceContainer className="flex min-h-0 flex-1 flex-col py-(--workspace-content-padding-y)">
          <Card asChild className="flex min-h-0 flex-1 flex-col p-4">
            <section {...region}>
              {encabezado}
              <div className="mx-auto flex min-h-0 w-full max-w-(--assistant-thread-width) flex-1 flex-col">
                {children}
                {aviso}
                {composer}
              </div>
            </section>
          </Card>
        </WorkspaceContainer>
      </div>,
      escenario,
    )
  }

  return (
    <section
      ref={panelRef}
      {...region}
      style={posicion}
      className={cn(
        "fixed z-50 flex flex-col overflow-hidden bg-card p-4 print:hidden",
        "inset-0 h-dvh pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]",
        "md:inset-x-auto md:top-auto md:h-(--assistant-panel-height) md:w-(--assistant-panel-width) md:rounded-2xl md:border md:border-border md:p-4 md:shadow-(--floating-shadow)",
        !posicion && "md:bottom-(--notice-edge) md:right-(--notice-edge)",
        arrastrando && "select-none",
      )}
    >
      {encabezado}
      {children}
      {aviso}
      {composer}
    </section>
  )
}
