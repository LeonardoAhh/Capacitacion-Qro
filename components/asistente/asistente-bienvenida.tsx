"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { ArrowUpRight, X } from "lucide-react"
import { useAppReducedMotion } from "@/components/app-transition"
import { Skeleton } from "@/components/ui/skeleton"
import { tramar } from "@/components/ui/toast/dither"
import { DitherText } from "@/components/ui/toast/dither-text"
import { cn } from "@/lib/utils"

const MATERIALIZE_MS = 260
const EXIT_MS = 180

/**
 * Bienvenida de 다리오 al entrar después de iniciar sesión: tarjeta junto a la rana con
 * el mismo tramado de Bayer y escritura `DitherText` que los toasts del sistema.
 */
export function AsistenteBienvenida({
  visible,
  saludo,
  presentacion,
  nombreAsistente,
  resumen,
  side,
  onResumen,
  onCerrar,
}: {
  visible: boolean
  saludo: string
  /** Frase que cambia en cada inicio de sesión (presentacionBienvenida). */
  presentacion: string
  nombreAsistente: string
  /** Resumen real del día; null mientras se consulta, undefined si no se pudo obtener. */
  resumen: string | null | undefined
  side: "left" | "right"
  onAbrir?: () => void
  onResumen: () => void
  onCerrar: () => void
}) {
  const reduced = useAppReducedMotion()
  const cardRef = useRef<HTMLElement>(null)
  const [rendered, setRendered] = useState(visible)
  const [cardReady, setCardReady] = useState(reduced)
  const [textHidden, setTextHidden] = useState(false)

  if (visible && !rendered) {
    setRendered(true)
    setCardReady(reduced)
    setTextHidden(false)
  }

  const leaving = rendered && !visible
  const shouldExitCard = leaving && (textHidden || !cardReady || reduced)

  useLayoutEffect(() => {
    const card = cardRef.current
    if (!rendered || !visible || cardReady || reduced || !card) return
    return tramar(card, 1, MATERIALIZE_MS, () => setCardReady(true))
  }, [rendered, visible, cardReady, reduced])

  useEffect(() => {
    if (!shouldExitCard) return
    const card = cardRef.current
    if (!reduced && card) {
      return tramar(card, 0, EXIT_MS, () => {
        setRendered(false)
        setCardReady(false)
        setTextHidden(false)
      })
    }
    const timer = window.setTimeout(() => {
      setRendered(false)
      setCardReady(false)
      setTextHidden(false)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [shouldExitCard, reduced])

  if (!rendered) return null

  const textVisible = cardReady && visible

  return (
    // Región con nombre y no role="dialog": no es modal, y la regla global de [role="dialog"]
    // (globals.css, sheets y drawers) le quitaba el padding inferior.
    <section
      ref={cardRef}
      aria-label={`Bienvenida de ${nombreAsistente}`}
      className={cn(
        "pointer-events-auto absolute bottom-2 w-80 max-w-[calc(100vw-7rem)] rounded-xl ui-floating-surface bg-card p-4 text-left",
        side === "left" ? "right-full mr-2" : "left-full ml-2",
      )}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-label-sm text-foreground">
            <DitherText
              text={saludo}
              visible={textVisible}
              reducedMotion={reduced}
              toneClass="text-primary-text"
              onHidden={() => setTextHidden(true)}
            />
          </p>
          <p className={cn("text-body-sm text-muted-foreground transition-opacity duration-(--motion-fast-duration)", textVisible ? "opacity-100" : "opacity-0")}>
            {presentacion}
          </p>
        </div>
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar bienvenida"
          className="-mr-1.5 -mt-1.5 grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      </div>

      {resumen !== undefined && (
        <div
          className={cn("mt-3 border-t pt-3 transition-opacity duration-(--motion-fast-duration)", textVisible ? "opacity-100" : "opacity-0")}
          aria-live="polite"
        >
          <p className="text-eyebrow uppercase text-muted-foreground">Hoy</p>
          {resumen === null ? (
            <Skeleton className="mt-1.5 h-4 w-4/5" aria-label="Consultando el resumen del día" />
          ) : (
            <button
              type="button"
              onClick={onResumen}
              className="group mt-1 flex w-full items-start gap-1 rounded-sm text-left text-body-sm text-foreground transition-colors hover:text-primary-text"
            >
              <span className="min-w-0 flex-1">{resumen}</span>
              <ArrowUpRight className="mt-0.5 size-3.5 shrink-0 text-muted-foreground group-hover:text-primary-text" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </section>
  )
}
