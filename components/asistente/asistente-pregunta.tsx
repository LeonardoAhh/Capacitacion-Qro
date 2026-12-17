"use client"

import { useLayoutEffect, useRef, useState } from "react"
import { Image as ImageIcon, Pencil } from "lucide-react"
import { Button } from "@/components/ui/button"
import { AccionMensaje } from "./asistente-acciones"

const MAX_LENGTH = 2000

/**
 * Pregunta de la persona. La última se puede editar ahí mismo: al enviarla, la respuesta
 * anterior se reemplaza por una nueva.
 */
export function AsistentePregunta({ texto, imagen, onEditar }: {
  texto: string
  imagen?: { preview?: string; nombre?: string }
  onEditar?: (nuevo: string) => void
}) {
  const [editando, setEditando] = useState(false)
  const [borrador, setBorrador] = useState(texto)
  const areaRef = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    const el = areaRef.current
    if (!el) return
    el.style.height = "0px"
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }, [borrador, editando])

  const cambiado = borrador.trim().length > 0 && borrador.trim() !== texto.trim()
  const cancelar = () => { setBorrador(texto); setEditando(false) }
  const enviar = () => {
    if (!cambiado || !onEditar) return
    setEditando(false)
    onEditar(borrador.trim())
  }

  if (editando && onEditar) {
    return (
      <div className="focus-group w-full max-w-[85%] rounded-xl border border-input bg-card p-2 shadow-(--composer-shadow) transition-[border-color,box-shadow,transform] duration-(--motion-base-duration) ease-(--motion-ease-spring)">
        <textarea
          ref={areaRef}
          value={borrador}
          maxLength={MAX_LENGTH}
          autoFocus
          onFocus={event => event.currentTarget.setSelectionRange(event.currentTarget.value.length, event.currentTarget.value.length)}
          onChange={event => setBorrador(event.target.value)}
          onKeyDown={event => {
            if (event.key === "Escape") {
              // Solo cancela la edición; no minimiza el asistente.
              event.stopPropagation()
              cancelar()
            } else if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              enviar()
            }
          }}
          aria-label="Editar tu pregunta"
          className="block w-full resize-none border-0 bg-transparent px-1.5 py-1 text-body-lg text-foreground md:text-body-md"
        />
        <div className="flex justify-end gap-1.5 pt-1">
          <Button type="button" size="sm" variant="ghost" onClick={cancelar}>Cancelar</Button>
          <Button type="button" size="sm" onClick={enviar} disabled={!cambiado}>Enviar</Button>
        </div>
      </div>
    )
  }

  // Con mouse, Editar va a un lado de la burbuja y aparece al pasar o con el teclado (no ocupa una
  // línea); en pantallas táctiles, sin hover, queda visible debajo.
  return (
    <div className="flex w-full flex-col items-end gap-1 [@media(hover:hover)]:flex-row-reverse [@media(hover:hover)]:items-center">
      <div className="max-w-[85%] space-y-2 rounded-xl rounded-br-md bg-muted px-3.5 py-2 text-body-md text-foreground">
        {imagen?.preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- vista previa local (data URL) del mensaje enviado.
          <img src={imagen.preview} alt={imagen.nombre ?? "Imagen adjunta"} className="max-h-40 rounded-md border border-border object-contain" />
        ) : imagen ? (
          <p className="inline-flex items-center gap-1.5 text-body-sm text-muted-foreground">
            <ImageIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{imagen.nombre ?? "Imagen adjunta"}</span>
          </p>
        ) : null}
        <p className="whitespace-pre-wrap break-words">{texto}</p>
      </div>
      {onEditar && (
        <AccionMensaje
          onClick={() => { setBorrador(texto); setEditando(true) }}
          aria-label="Editar tu pregunta"
          className="shrink-0 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100"
        >
          <Pencil className="size-3.5" aria-hidden="true" />
          <span>Editar</span>
        </AccionMensaje>
      )}
    </div>
  )
}
