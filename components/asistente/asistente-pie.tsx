"use client"

import { useState } from "react"
import { RefreshCw } from "lucide-react"
import type { WidgetsAsistente } from "@/lib/asistente/conocimiento"
import { textoParaCopiar } from "@/lib/asistente/markdown"
import { cn } from "@/lib/utils"
import { AccionMensaje, BotonCopiar } from "./asistente-acciones"
import { FuentesRespuesta, ListaFuentes } from "./asistente-actividad"
import { AccesosRespuesta } from "./asistente-widgets"

/**
 * Un solo renglón al pie de cada respuesta: primero los accesos y descargas, después cuántas
 * fuentes consultó, Copiar y, en la última, Regenerar. Si no caben, ese grupo baja completo.
 * Las fuentes se despliegan debajo del renglón.
 */
export function PieRespuesta({
  texto,
  pasos,
  segundos,
  widgets,
  onNavigate,
  onRegenerar,
}: {
  /** Sin texto (respuesta detenida) no se ofrece Copiar. */
  texto?: string
  pasos: readonly string[]
  segundos?: number
  widgets?: WidgetsAsistente
  onNavigate: (href: string) => void
  onRegenerar?: () => void
}) {
  const [fuentesAbiertas, setFuentesAbiertas] = useState(false)
  const conAccesos = Boolean(widgets?.exports?.length || widgets?.actions?.length)

  return (
    <div className="mt-2">
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        <AccesosRespuesta widgets={widgets} onNavigate={onNavigate} />
        {/* Siempre en el mismo lugar: después de los accesos o, sin ellos, al inicio del renglón. */}
        <div className={cn("flex items-center gap-0.5", !conAccesos && "-ml-1.5")}>
          {pasos.length > 0 && (
            <FuentesRespuesta pasos={pasos} segundos={segundos} abierto={fuentesAbiertas} onCambiar={() => setFuentesAbiertas(v => !v)} />
          )}
          {texto && <BotonCopiar texto={textoParaCopiar(texto)} />}
          {onRegenerar && (
            <AccionMensaje onClick={onRegenerar} aria-label="Generar otra respuesta">
              <RefreshCw className="size-3.5" aria-hidden="true" />
              <span>Regenerar</span>
            </AccionMensaje>
          )}
        </div>
      </div>
      {fuentesAbiertas && <ListaFuentes pasos={pasos} />}
    </div>
  )
}
