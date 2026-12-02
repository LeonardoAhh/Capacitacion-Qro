"use client"

import { useEffect, useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"

export interface TourStep {
  title: string
  description: ReactNode
}

function leerVisto(key: string): boolean | null {
  try {
    return window.localStorage.getItem(key) === "1"
  } catch {
    return null
  }
}

/**
 * Recorrido de primera vez de una función: se muestra tras un momento en la página mientras no se
 * haya terminado, omitido o usado la función. `done` lo da por visto en este navegador. Sin
 * almacenamiento no se muestra (no habría forma de recordar que ya se vio).
 */
export function useFirstRunTour(key: string, enabled: boolean, delayMs = 1200) {
  const [show, setShow] = useState(false)
  useEffect(() => {
    if (!enabled || leerVisto(key) !== false) return
    const timer = window.setTimeout(() => setShow(true), delayMs)
    return () => window.clearTimeout(timer)
  }, [delayMs, enabled, key])

  const done = () => {
    setShow(false)
    try { window.localStorage.setItem(key, "1") } catch { /* sin almacenamiento */ }
  }
  return { show: show && enabled, done }
}

/**
 * Recorrido corto anclado a un control real (el botón de la función): un globo con "Paso N de M",
 * título, explicación y Atrás / Siguiente; el último paso termina con `finishLabel` (p. ej.
 * "Probar"). Mientras está abierto, el contorno del control pulsa. No roba el foco ni se cierra al
 * hacer clic fuera: se cierra con Omitir, Esc o el último paso.
 */
export function TourPopover({ open, steps, finishLabel = "Entendido", onSkip, onFinish, children }: {
  open: boolean
  steps: readonly TourStep[]
  finishLabel?: string
  /** Omitir o Esc. */
  onSkip: () => void
  onFinish: () => void
  /** El control al que apunta el recorrido. */
  children: ReactNode
}) {
  const [index, setIndex] = useState(0)
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setIndex(0)
  }

  const paso = steps[Math.min(index, steps.length - 1)]
  const ultimo = index >= steps.length - 1

  return (
    <Popover open={open && Boolean(paso)} onOpenChange={next => { if (!next) onSkip() }}>
      <PopoverAnchor asChild>
        <span className="relative inline-flex">
          {children}
          {/* Pulso del contorno mientras el recorrido está abierto; sin animación con movimiento reducido. */}
          {open && <span aria-hidden="true" className="pointer-events-none absolute inset-0 animate-ping rounded-md border-2 border-primary motion-reduce:animate-none" />}
        </span>
      </PopoverAnchor>
      {paso && (
        <PopoverContent side="bottom" align="end" sideOffset={10} aria-label={paso.title} className="w-72"
          onOpenAutoFocus={event => event.preventDefault()}
          onInteractOutside={event => event.preventDefault()}>
          <div key={index} className="step-enter space-y-1.5">
            {steps.length > 1 && (
              <p className="text-body-sm tabular-nums text-muted-foreground" aria-live="polite">Paso {index + 1} de {steps.length}</p>
            )}
            <p className="text-label-sm text-foreground">{paso.title}</p>
            <div className="text-body-sm text-muted-foreground">{paso.description}</div>
          </div>
          <div className="mt-4 flex items-center gap-2">
            {!ultimo && <Button type="button" variant="ghost" size="sm" className="-ml-2 text-muted-foreground" onClick={onSkip}>Omitir</Button>}
            <div className="ml-auto flex gap-2">
              {index > 0 && <Button type="button" variant="outline" size="sm" onClick={() => setIndex(index - 1)}>Atrás</Button>}
              {ultimo
                ? <Button type="button" size="sm" onClick={onFinish}>{finishLabel}</Button>
                : <Button type="button" size="sm" onClick={() => setIndex(index + 1)}>Siguiente</Button>}
            </div>
          </div>
        </PopoverContent>
      )}
    </Popover>
  )
}
