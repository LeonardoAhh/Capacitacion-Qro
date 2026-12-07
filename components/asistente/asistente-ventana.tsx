"use client"

import type { ReactNode } from "react"
import { CircleAlert, RotateCcw } from "lucide-react"
import { SidePanel } from "@/components/ui/side-panel"
import { cn } from "@/lib/utils"
import { AccionMensaje } from "./asistente-acciones"

export const ASISTENTE_PANEL_ID = "panel-asistente"

/**
 * Chat abierto dentro del panel derecho (SidePanel): la conversación, el aviso de error y el campo.
 * En escritorio es el panel lateral; en teléfono y tablet, la hoja a pantalla completa.
 */
export function AsistenteVentana({
  open,
  nombre,
  lateral,
  encabezado,
  error,
  onReintentar,
  onCerrar,
  composer,
  children,
}: {
  open: boolean
  nombre: string
  /** Panel lateral de escritorio (mismo criterio que SidePanel); solo cambia el relleno. */
  lateral: boolean
  encabezado: ReactNode
  error: string | null
  /** Si la pregunta quedó sin respuesta, el aviso ofrece volver a intentarlo. */
  onReintentar?: () => void
  onCerrar: () => void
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

  return (
    <SidePanel open={open} id={ASISTENTE_PANEL_ID} label={nombre} encabezado={encabezado} onClose={onCerrar}>
      <div className={cn("flex min-h-0 flex-1 flex-col", lateral ? "p-3" : "px-4 py-3 [html[data-teclado]_&]:pb-2")}>
        {children}
        {aviso}
        {composer}
      </div>
    </SidePanel>
  )
}
