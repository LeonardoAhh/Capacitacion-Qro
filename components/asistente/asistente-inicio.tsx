"use client"

import type { FrogMascotState } from "@/components/ui/ai-agent-mascot"
import { FrogMascotLazy } from "@/components/ui/ai-agent-mascot-lazy"

/** Chat vacío: la rana, el saludo, qué se puede pedir en esta página y el resumen del día. */
export function AsistenteInicio({
  nombre,
  mascotState,
  saludo,
  subtitulo,
  resumen,
  busy,
  onResumen,
}: {
  nombre: string
  mascotState: FrogMascotState
  saludo: string
  subtitulo: string
  resumen?: string
  busy: boolean
  onResumen: () => void
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col justify-center overflow-hidden">
      <div className="flex flex-col items-center gap-3 px-4 text-center">
        <FrogMascotLazy state={mascotState} size={112} name={nombre} showTag={false} followPointer />
        <div className="space-y-1">
          <h3 className="text-heading-md text-foreground">{saludo}</h3>
          <p className="text-body-sm text-muted-foreground">{subtitulo}</p>
          {resumen && (
            <button
              type="button"
              disabled={busy}
              onClick={onResumen}
              className="mt-1 inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-body-sm text-primary-text transition-colors duration-(--motion-fast-duration) hover:bg-muted disabled:opacity-50"
            >
              {resumen}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
