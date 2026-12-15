"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { ArrowUp, Mic, MicOff, Square } from "lucide-react"
import { useAppReducedMotion } from "@/components/app-transition"
import { useLecturaNavegador } from "@/lib/hooks/useLecturaNavegador"
import { cn } from "@/lib/utils"
import { Pista } from "@/components/ui/tooltip"

const MAX_LENGTH = 2000

interface SpeechRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

type SpeechCtor = new () => SpeechRecognitionLike

function obtenerSpeechCtor(): SpeechCtor | null {
  if (typeof window === "undefined") return null
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

const soportaDictado = () => Boolean(obtenerSpeechCtor())

/**
 * Campo para preguntar: una sola superficie con el texto que crece y el botón de enviar.
 * Mientras llega la respuesta se puede seguir escribiendo la siguiente; el botón la detiene.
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
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const baseTextRef = useRef("")
  const reduced = useAppReducedMotion()
  const conVoz = useLecturaNavegador(soportaDictado, false)
  const [escuchando, setEscuchando] = useState(false)
  const canSend = value.trim().length > 0 && !busy

  useLayoutEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = "0px"
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`
  }, [value])

  useEffect(() => () => {
    recognitionRef.current?.stop()
    recognitionRef.current = null
  }, [])

  const alternarDictado = () => {
    if (escuchando) {
      recognitionRef.current?.stop()
      return
    }
    const Ctor = obtenerSpeechCtor()
    if (!Ctor) return
    const rec = new Ctor()
    rec.lang = "es-MX"
    rec.continuous = false
    rec.interimResults = true
    baseTextRef.current = value.trim()
    rec.onresult = (event) => {
      const partes: string[] = []
      for (let i = 0; i < event.results.length; i++) {
        const texto = event.results[i]?.[0]?.transcript?.trim()
        if (texto) partes.push(texto)
      }
      const dictado = partes.join(" ")
      const prefijo = baseTextRef.current
      const combinado = prefijo ? `${prefijo} ${dictado}` : dictado
      onChange(combinado.slice(0, MAX_LENGTH))
    }
    rec.onerror = () => {
      setEscuchando(false)
      recognitionRef.current = null
    }
    rec.onend = () => {
      setEscuchando(false)
      recognitionRef.current = null
    }
    recognitionRef.current = rec
    setEscuchando(true)
    try {
      rec.start()
    } catch {
      setEscuchando(false)
      recognitionRef.current = null
    }
  }

  const enviarLimpio = () => {
    if (escuchando) recognitionRef.current?.stop()
    onSubmit()
  }

  return (
    <div className="safe-bottom-content shrink-0 pt-2">
      {/* Borde de campo (3:1), fondo de tarjeta y elevación propia (--composer-shadow) que no se sale
          de la ventana; al escribir sube 1px y la sombra crece (focus-group, globals.css). */}
      <div className="focus-group flex items-end gap-1.5 rounded-(--radius-panel) border border-input bg-card py-2 pl-3.5 pr-2 shadow-(--composer-shadow) transition-[border-color,box-shadow,transform] duration-(--motion-base-duration) ease-(--motion-ease-spring) hover:border-muted-foreground">
        <textarea
          ref={textareaRef}
          rows={1}
          autoFocus={autoFocus}
          value={value}
          maxLength={MAX_LENGTH}
          onChange={event => onChange(event.target.value)}
          onKeyDown={event => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              if (canSend) enviarLimpio()
            }
          }}
          placeholder={escuchando ? "Escuchando…" : "Pregúntale a Darío"}
          aria-label="Pregunta para Darío"
          className="block max-h-28 min-h-8 w-full resize-none border-0 bg-transparent py-1 text-body-lg text-foreground placeholder:text-muted-foreground disabled:opacity-60 md:text-body-md"
        />

        {conVoz && (
          <Pista texto={escuchando ? "Detener dictado" : "Dictar por voz"}><button
            type="button"
            onClick={alternarDictado}
            aria-label={escuchando ? "Detener dictado" : "Dictar pregunta por voz"}
            aria-pressed={escuchando}
            className={cn(
              "relative touch-target grid size-8 shrink-0 place-items-center rounded-md transition-colors duration-(--motion-fast-duration)",
              escuchando
                ? "bg-card text-destructive ring-1 ring-inset ring-destructive"
                : "text-muted-foreground hover:bg-row-hover hover:text-foreground",
            )}
          >
            {escuchando ? <MicOff className="size-4" aria-hidden="true" /> : <Mic className="size-4" aria-hidden="true" />}
          </button></Pista>
        )}

        <motion.button
          type="button"
          onClick={busy ? onStop : enviarLimpio}
          disabled={!busy && !canSend}
          aria-label={busy ? "Detener respuesta" : "Enviar pregunta"}
          whileTap={reduced ? undefined : { scale: 0.92 }}
          className={cn(
            "relative touch-target grid size-8 shrink-0 place-items-center rounded-md transition-colors duration-(--motion-fast-duration)",
            busy || canSend
              ? "bg-primary text-primary-foreground ui-hover-primary"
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
