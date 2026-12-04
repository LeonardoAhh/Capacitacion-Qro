"use client"

import type { HTMLAttributes, ReactNode } from "react"
import { GripHorizontal, Maximize2, Minimize2, RotateCcw, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { FrogMascotState } from "@/components/ui/ai-agent-mascot"
import { FrogMascotLazy } from "@/components/ui/ai-agent-mascot-lazy"
import { cn } from "@/lib/utils"

function BotonEncabezado({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      data-no-drag=""
      className="relative touch-target h-8 w-8 px-0 text-muted-foreground"
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      {children}
    </Button>
  )
}

/**
 * Barra superior del chat: nombre, estado de límite y acciones (nueva consulta, expandir o reducir
 * en escritorio, y cerrar). En la ventana flotante también es el asa para moverla. En el teléfono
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
      {arrastre && <GripHorizontal className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
      {tieneMensajes && (
        <FrogMascotLazy state={mascotState} size={28} name={nombre} showTag={false} className="pointer-events-none shrink-0" />
      )}
      <h2 className="truncate text-label-sm text-foreground">{nombre}</h2>
      {enLimite && (
        <span className="flex items-center gap-1.5 text-body-sm text-muted-foreground" aria-live="polite">
          <span aria-hidden="true" className="size-1.5 rounded-sm bg-warning" />
          <span>Límite</span>
        </span>
      )}
      <div className="ml-auto flex items-center gap-0.5">
        {tieneMensajes && (
          <BotonEncabezado label="Nueva consulta" onClick={onNueva}>
            <RotateCcw className="size-3.5" aria-hidden="true" />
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
