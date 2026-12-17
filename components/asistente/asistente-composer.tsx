"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { ArrowUp, ImagePlus, Mic, MicOff, Square, X } from "lucide-react"
import { useAppReducedMotion } from "@/components/app-transition"
import { Pista } from "@/components/ui/tooltip"
import type { AdjuntoImagenAsistente } from "@/lib/asistente/conocimiento"
import { useLecturaNavegador } from "@/lib/hooks/useLecturaNavegador"
import { comprimirImagen } from "@/lib/imagen/comprimir"
import { notify } from "@/lib/notify"
import { cn } from "@/lib/utils"

const MAX_LENGTH = 2000
const MAX_IMAGEN_BYTES = 8 * 1024 * 1024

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

function blobADataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ""))
    reader.onerror = () => reject(new Error("No se pudo leer la imagen"))
    reader.readAsDataURL(blob)
  })
}

async function prepararAdjunto(archivo: File): Promise<AdjuntoImagenAsistente> {
  if (!archivo.type.startsWith("image/")) {
    throw new Error("Solo se pueden adjuntar imágenes.")
  }
  if (archivo.size > MAX_IMAGEN_BYTES) {
    throw new Error("La imagen es demasiado pesada.")
  }
  let blob: Blob = archivo
  let mimeType: AdjuntoImagenAsistente["mimeType"] =
    archivo.type === "image/png" || archivo.type === "image/webp" ? archivo.type : "image/jpeg"
  try {
    blob = await comprimirImagen(archivo, 1280, 0.82)
    mimeType = "image/jpeg"
  } catch {
    // Si el navegador no puede recomprimirla, se envía tal cual si entra en el límite.
  }
  const dataUrl = await blobADataUrl(blob)
  const comma = dataUrl.indexOf(",")
  const data = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl
  if (!data || data.length > 2_100_000) {
    throw new Error("La imagen quedó demasiado pesada para enviarla.")
  }
  return {
    data,
    mimeType,
    preview: dataUrl,
    nombre: archivo.name || "Imagen pegada",
  }
}

/**
 * Campo para preguntar: texto que crece, dictado por voz, adjuntar o pegar captura/imagen y
 * botón de enviar. Mientras llega la respuesta se puede seguir escribiendo; el botón la detiene.
 */
export function AsistenteComposer({
  value,
  onChange,
  onSubmit,
  onStop,
  busy,
  autoFocus = false,
  imagen,
  onImagenChange,
}: {
  value: string
  onChange: (next: string) => void
  onSubmit: () => void
  onStop: () => void
  busy: boolean
  /** En escritorio el cursor queda listo para escribir al abrir o al cambiar de tamaño. */
  autoFocus?: boolean
  imagen?: AdjuntoImagenAsistente | null
  onImagenChange?: (next: AdjuntoImagenAsistente | null) => void
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const baseTextRef = useRef("")
  const reduced = useAppReducedMotion()
  const conVoz = useLecturaNavegador(soportaDictado, false)
  const [escuchando, setEscuchando] = useState(false)
  const canSend = (value.trim().length > 0 || Boolean(imagen)) && !busy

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

  const cargarArchivo = async (archivo: File | null | undefined) => {
    if (!archivo || !onImagenChange) return
    try {
      const listo = await prepararAdjunto(archivo)
      onImagenChange(listo)
    } catch (cause) {
      notify.error("No se pudo adjuntar la imagen", {
        description: cause instanceof Error ? cause.message : undefined,
      })
    }
  }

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
      <div className="focus-group flex flex-col gap-2 rounded-xl border border-input bg-card py-2 pl-3.5 pr-2 shadow-(--composer-shadow) transition-[border-color,box-shadow,transform] duration-(--motion-base-duration) ease-(--motion-ease-spring) hover:border-muted-foreground">
        {imagen && onImagenChange && (
          <div className="flex items-center gap-2 pr-1">
            <div className="relative inline-flex items-center gap-2 rounded-md border border-border bg-(--card-surface) p-1 pr-2">
              {imagen.preview && (
                // eslint-disable-next-line @next/next/no-img-element -- vista previa en memoria (data URL) antes de enviar.
                <img src={imagen.preview} alt="Vista previa de imagen adjunta" className="size-9 rounded-sm object-cover" />
              )}
              <span className="max-w-40 truncate text-body-sm text-foreground">{imagen.nombre ?? "Imagen"}</span>
              <button
                type="button"
                aria-label="Quitar imagen"
                onClick={() => onImagenChange(null)}
                className="relative touch-target grid size-6 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-row-hover hover:text-destructive"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        <div className="flex items-end gap-1.5">
          <textarea
            ref={textareaRef}
            rows={1}
            autoFocus={autoFocus}
            value={value}
            maxLength={MAX_LENGTH}
            onChange={event => onChange(event.target.value)}
            onPaste={event => {
              if (!onImagenChange) return
              const items = event.clipboardData?.items
              if (!items) return
              for (let i = 0; i < items.length; i++) {
                if (items[i].type.startsWith("image/")) {
                  const file = items[i].getAsFile()
                  if (file) {
                    event.preventDefault()
                    void cargarArchivo(file)
                    break
                  }
                }
              }
            }}
            onKeyDown={event => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                if (canSend) enviarLimpio()
              }
            }}
            placeholder={escuchando ? "Escuchando…" : imagen ? "Pregunta sobre esta imagen…" : "Pregúntale a Darío"}
            aria-label="Pregunta para Darío"
            className="block max-h-28 min-h-8 w-full resize-none border-0 bg-transparent py-1 text-body-lg text-foreground placeholder:text-muted-foreground disabled:opacity-60 md:text-body-md"
          />

          {onImagenChange && (
            <>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={event => {
                  const file = event.target.files?.[0]
                  event.target.value = ""
                  void cargarArchivo(file)
                }}
              />
              <Pista texto="Adjuntar imagen"><button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={busy}
                aria-label="Adjuntar imagen"
                className="relative touch-target grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors duration-(--motion-fast-duration) hover:bg-row-hover hover:text-foreground disabled:opacity-50"
              >
                <ImagePlus className="size-4" aria-hidden="true" />
              </button></Pista>
            </>
          )}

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
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={busy ? "stop" : "send"}
                initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.7 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.7 }}
                transition={{ duration: 0.12 }}
                className="flex items-center justify-center"
              >
                {busy
                  ? <Square className="size-3.5 fill-current" aria-hidden="true" />
                  : <ArrowUp className="size-4" aria-hidden="true" />}
              </motion.span>
            </AnimatePresence>
          </motion.button>
        </div>
      </div>
    </div>
  )
}
