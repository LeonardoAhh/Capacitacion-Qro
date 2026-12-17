"use client"

import type { ReactNode } from "react"
import { MessagesSquare, SlidersHorizontal, SquarePen, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { FrogMascotState } from "@/components/ui/ai-agent-mascot"
import { FrogMascotLazy } from "@/components/ui/ai-agent-mascot-lazy"
import { Pista } from "@/components/ui/tooltip"

function BotonEncabezado({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <Pista texto={label}><Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      onClick={onClick}
    >
      {children}
    </Button></Pista>
  )
}

/**
 * Barra superior del chat: nombre, estado de límite y acciones (conversaciones, nueva consulta y
 * cerrar). En el teléfono cerrar va a la izquierda y nueva consulta a la derecha.
 */
export function AsistenteEncabezado({
  nombre,
  mascotState,
  tieneMensajes,
  enLimite,
  desktop,
  onNueva,
  onCerrar,
  hayConversaciones = false,
  viendoConversaciones = false,
  onConversaciones,
  onPersonalizar,
}: {
  nombre: string
  mascotState: FrogMascotState
  tieneMensajes: boolean
  enLimite: boolean
  desktop: boolean
  onNueva: () => void
  onCerrar: () => void
  /** Con conversaciones guardadas aparece el botón para verlas. */
  hayConversaciones?: boolean
  viendoConversaciones?: boolean
  onConversaciones?: () => void
  onPersonalizar?: () => void
}) {
  return (
    <header className="flex shrink-0 items-center gap-2">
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
        {onPersonalizar && (
          <BotonEncabezado label="Personalizar asistente" onClick={onPersonalizar}>
            <SlidersHorizontal className="size-3.5" aria-hidden="true" />
          </BotonEncabezado>
        )}
        {desktop && (
          <BotonEncabezado label="Cerrar asistente" onClick={onCerrar}>
            <X className="size-4" aria-hidden="true" />
          </BotonEncabezado>
        )}
      </div>
    </header>
  )
}
