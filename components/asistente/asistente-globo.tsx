"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { X } from "lucide-react"
import { useAppReducedMotion } from "@/components/app-transition"
import { tramar } from "@/components/ui/toast/dither"
import { DitherText } from "@/components/ui/toast/dither-text"
import { cn } from "@/lib/utils"

const MATERIALIZE_MS = 260
const EXIT_MS = 180

/**
 * Globito flotante breve junto a la mascota 3D cerrada: entra y sale con el mismo
 * tramado de Bayer y escritura `DitherText` que los toasts del sistema.
 */
export function AsistenteGlobo({
  visible,
  texto,
  side,
  onSelect,
  onDismiss,
}: {
  visible: boolean
  texto: string
  side: "left" | "right"
  onSelect: () => void
  onDismiss: () => void
}) {
  const reduced = useAppReducedMotion()
  const cardRef = useRef<HTMLDivElement>(null)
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

  // Entrada: la tarjeta se trama en orden de Bayer antes de escribir el texto.
  useLayoutEffect(() => {
    const card = cardRef.current
    if (!rendered || !visible || cardReady || reduced || !card) return
    return tramar(card, 1, MATERIALIZE_MS, () => setCardReady(true))
  }, [rendered, visible, cardReady, reduced])

  // Salida: al terminar de disolverse el texto, la tarjeta se trama hacia afuera.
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
    <div
      ref={cardRef}
      role="status"
      aria-live="polite"
      className={cn(
        "pointer-events-auto absolute top-1/2 flex w-max max-w-56 -translate-y-1/2 items-start gap-1 rounded-xl ui-floating-surface bg-card py-2 pl-3 pr-1.5 text-left",
        side === "left" ? "right-full mr-2" : "left-full ml-2",
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        className="min-w-0 flex-1 text-left text-body-sm text-foreground transition-colors hover:text-primary-text"
      >
        <DitherText
          text={texto}
          visible={textVisible}
          reducedMotion={reduced}
          toneClass="text-primary-text"
          onHidden={() => setTextHidden(true)}
        />
      </button>
      <button
        type="button"
        onClick={event => {
          event.stopPropagation()
          onDismiss()
        }}
        aria-label="Ocultar aviso de 다리오"
        className="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  )
}
