"use client"

import type { HTMLAttributes, ReactNode } from "react"
import { Maximize2, MessagesSquare, Minimize2, SquarePen, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { FrogMascotState } from "@/components/ui/ai-agent-mascot"
import { FrogMascotLazy } from "@/components/ui/ai-agent-mascot-lazy"
import { cn } from "@/lib/utils"
import { Pista } from "@/components/ui/tooltip"

function BotonEncabezado({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <Pista texto={label}><Button
      type="button"
      variant="ghost"
      size="sm"
      data-no-drag=""
      className="relative touch-target h-8 w-8 px-0 text-muted-foreground"
      aria-label={label}
      onClick={onClick}
    >
      {children}
    </Button></Pista>
  )
}

/**
 * Barra superior del chat: nombre, estado de límite y acciones (nueva consulta, expandir o reducir
 * en escritorio, y cerrar). En la ventana flotante también es el asa para moverla (el cursor de mano lo indica). En el teléfono
 * cerrar va a la izquierda y nueva consulta a la derecha.
 */
export function AsistenteEncabezado({
  nombre,
  mascotState,
  tieneMensajes,
  enLimite,
  desktop,
  expandido,
  arrastre,
  arrastrando,
  onNueva,
  onExpandir,
  onCerrar,
  hayConversaciones = false,
  viendoConversaciones = false,
  onConversaciones,
}: {
  nombre: string
  mascotState: FrogMascotState
  tieneMensajes: boolean
  enLimite: boolean
  desktop: boolean
  expandido: boolean
  /** Manejadores de arrastre; solo la ventana flotante de escritorio los pasa. */
  arrastre?: HTMLAttributes<HTMLElement>
  arrastrando: boolean
  onNueva: () => void
  onExpandir: () => void
  onCerrar: () => void
  /** Con conversaciones guardadas aparece el botón para verlas. */
  hayConversaciones?: boolean
  viendoConversaciones?: boolean
  onConversaciones?: () => void
}) {
  return (
    <header
      {...arrastre}
      className={cn(
        "flex shrink-0 items-center gap-2",
        // En el teléfono el espacio lo da la barra que lo envuelve.
        desktop && "pb-2",
        arrastre && (arrastrando ? "touch-none cursor-grabbing" : "touch-none cursor-grab"),
      )}
    >
      {/* En el teléfono la X va a la izquierda, donde se espera la salida; el pulgar alcanza las dos esquinas. */}
      {!desktop && (
        <BotonEncabezado label="Cerrar asistente" onClick={onCerrar}>
          <X className="size-4" aria-hidden="true" />
        </BotonEncabezado>
      )}
      {tieneMensajes && (
        <FrogMascotLazy state={mascotState} tamano="chica" name={nombre} showTag={false} className="pointer-events-none shrink-0" />
      )}
      <h2 className="truncate text-label-sm text-foreground">{nombre}</h2>
      {enLimite && (
        <span className="flex items-center gap-1.5 text-body-sm text-muted-foreground" aria-live="polite">
          <span aria-hidden="true" className="size-1.5 rounded-sm bg-warning" />
          <span>En pausa</span>
        </span>
      )}
      <div className="ml-auto flex items-center gap-0.5">
        {hayConversaciones && onConversaciones && (
          <BotonEncabezado label={viendoConversaciones ? "Volver al chat" : "Conversaciones"} onClick={onConversaciones}>
            <MessagesSquare className="size-3.5" aria-hidden="true" />
          </BotonEncabezado>
        )}
        {tieneMensajes && !viendoConversaciones && (
          <BotonEncabezado label="Nueva consulta" onClick={onNueva}>
            <SquarePen className="size-3.5" aria-hidden="true" />
          </BotonEncabezado>
        )}
        {desktop && (
          <BotonEncabezado label={expandido ? "Reducir a ventana" : "Expandir"} onClick={onExpandir}>
            {expandido ? <Minimize2 className="size-3.5" aria-hidden="true" /> : <Maximize2 className="size-3.5" aria-hidden="true" />}
          </BotonEncabezado>
        )}
        {desktop && (
          <BotonEncabezado label="Minimizar asistente" onClick={onCerrar}>
            <X className="size-4" aria-hidden="true" />
          </BotonEncabezado>
        )}
      </div>
    </header>
  )
}
