"use client"

import { useEffect, useLayoutEffect, useRef } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { ArrowUp, Square } from "lucide-react"
import { useAppReducedMotion } from "@/components/app-transition"
import { cn } from "@/lib/utils"

const MAX_LENGTH = 2000

/**
 * Compositor minimalista de consulta: superficie redondeada única con textarea autoajustable
 * sin contorno interno y botón animado de enviar/detener integrado.
 */
export function AsistenteComposer({
  value,
  onChange,
  onSubmit,
  onStop,
  busy,
  autoFocus = false,
}: {
  value: string
  onChange: (next: string) => void
  onSubmit: () => void
  onStop: () => void
  busy: boolean
  /** En escritorio el cursor queda listo para escribir al abrir o al cambiar de tamaño. */
  autoFocus?: boolean
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const reduced = useAppReducedMotion()
  const canSend = value.trim().length > 0 && !busy

  // Mientras responde el campo se deshabilita y el foco cae al body: al terminar vuelve al campo,
  // salvo que la persona ya esté en otro control.
  useEffect(() => {
    if (busy || !autoFocus) return
    const el = textareaRef.current
    if (el && (document.activeElement === document.body || document.activeElement === null)) el.focus()
  }, [busy, autoFocus])

  useLayoutEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = "0px"
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`
  }, [value])

  return (
    <div className="safe-bottom-content shrink-0 pt-2">
      <div className="focus-group flex items-end gap-2 rounded-2xl border border-border bg-muted/40 py-2 pl-3.5 pr-2 transition-colors duration-(--motion-fast-duration) focus-within:border-input focus-within:bg-card">
        <textarea
          ref={textareaRef}
          rows={1}
          autoFocus={autoFocus}
          value={value}
          maxLength={MAX_LENGTH}
          disabled={busy}
          onChange={event => onChange(event.target.value)}
          onKeyDown={event => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              if (canSend) onSubmit()
            }
          }}
          placeholder="Pregúntale a 라흐…"
          aria-label="Pregunta para 라흐"
          className="block max-h-28 min-h-8 w-full resize-none border-0 bg-transparent py-1 text-body-lg text-foreground placeholder:text-muted-foreground disabled:opacity-60 md:text-body-md"
        />

        <motion.button
          type="button"
          onClick={busy ? onStop : onSubmit}
          disabled={!busy && !canSend}
          aria-label={busy ? "Detener respuesta" : "Enviar pregunta"}
          whileTap={reduced ? undefined : { scale: 0.92 }}
          className={cn(
            "relative touch-target grid size-8 shrink-0 place-items-center rounded-md transition-colors duration-(--motion-fast-duration)",
            busy || canSend
              ? "bg-primary text-primary-foreground hover:bg-primary/90"
              : "cursor-not-allowed bg-muted text-muted-foreground",
          )}
        >
          <AnimatePresence mode="popLayout" initial={false}>
            {busy ? (
              <motion.span
                key="stop"
                initial={reduced ? false : { scale: 0 }}
                animate={{ scale: 1 }}
                exit={reduced ? undefined : { scale: 0 }}
              >
                <Square className="size-3 fill-current" aria-hidden="true" />
              </motion.span>
            ) : (
              <motion.span
                key="send"
                initial={reduced ? false : { scale: 0, y: 4 }}
                animate={{ scale: 1, y: 0 }}
                exit={reduced ? undefined : { scale: 0, y: -4 }}
              >
                <ArrowUp className="size-4" aria-hidden="true" />
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>
      </div>
    </div>
  )
}
