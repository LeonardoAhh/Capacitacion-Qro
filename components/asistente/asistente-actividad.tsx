"use client"

import { useEffect, useState } from "react"
import { BadgeCheck, ChevronRight } from "lucide-react"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"

/** Fila de estado en vivo con paso actual, segundos transcurridos y detalle colapsable. */
export function AsistenteActividad({
  steps,
  active,
  elapsedSec,
}: {
  steps: readonly string[]
  active: boolean
  elapsedSec?: number
}) {
  const [expanded, setExpanded] = useState(false)
  const [liveSec, setLiveSec] = useState(0)

  useEffect(() => {
    if (!active) return
    const started = Date.now()
    const id = window.setInterval(() => {
      setLiveSec(Math.floor((Date.now() - started) / 1000))
    }, 1000)
    return () => window.clearInterval(id)
  }, [active])

  const pasosConsulta = steps.filter(s => s !== "Preparando respuesta")
  if (!active && pasosConsulta.length === 0) return null

  const etiquetaActual = active
    ? steps[steps.length - 1] ?? "Analizando tu consulta"
    : pasosConsulta.length === 1
      ? pasosConsulta[0]
      : `Consultó ${pasosConsulta.length} fuentes`

  const segundos = active ? liveSec : (elapsedSec ?? 0)
  const puedeExpandir = pasosConsulta.length > 0

  return (
    <div className={cn("w-full", active ? "py-1" : "mb-1.5")}>
      <button
        type="button"
        onClick={() => puedeExpandir && setExpanded(prev => !prev)}
        disabled={!puedeExpandir}
        aria-expanded={puedeExpandir ? expanded : undefined}
        className={cn(
          "flex w-full items-center gap-2 rounded-md py-1 text-left transition-colors duration-(--motion-fast-duration)",
          puedeExpandir ? "hover:text-foreground" : "cursor-default",
        )}
      >
        {active ? (
          <Spinner className="size-4 shrink-0 text-primary-text" />
        ) : (
          <BadgeCheck className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        )}
        <span
          className={cn(
            "min-w-0 flex-1 truncate text-body-sm",
            active ? "font-medium text-foreground" : "text-muted-foreground",
          )}
        >
          {etiquetaActual}
        </span>
        {segundos > 0 && (
          <span className="shrink-0 text-body-sm tabular-nums text-muted-foreground">
            {segundos}s
          </span>
        )}
        {puedeExpandir && (
          <ChevronRight
            className={cn(
              "size-3.5 shrink-0 text-muted-foreground transition-transform duration-(--motion-fast-duration)",
              expanded && "rotate-90",
            )}
            aria-hidden="true"
          />
        )}
      </button>

      {expanded && pasosConsulta.length > 0 && (
        <ul className="mt-1 space-y-1 border-l border-border pl-3 text-body-sm text-muted-foreground">
          {pasosConsulta.map((paso, idx) => {
            const esUltimoActivo = active && idx === pasosConsulta.length - 1 && steps[steps.length - 1] === paso
            return (
              <li key={`${paso}-${idx}`} className="flex items-center gap-2">
                {esUltimoActivo ? (
                  <Spinner className="size-3 shrink-0 text-primary-text" />
                ) : (
                  <BadgeCheck className="size-3.5 shrink-0 text-success" aria-hidden="true" />
                )}
                <span className="truncate">{paso}</span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
