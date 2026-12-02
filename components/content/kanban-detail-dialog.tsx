"use client"

import { useState } from "react"
import { Trash2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { KanbanAvatar } from "@/components/content/kanban-meta"
import {
  formatHace, limpiarAlEscribir, MAX_COMENTARIO, MAX_PASO, MAX_PASOS, normalizarTexto,
  type KanbanComentario, type KanbanMiembro, type KanbanPaso, type KanbanTarjeta,
} from "@/lib/kanban"
import { describeSupabaseError } from "@/lib/supabase/errors"

const SECTION_TITLE = "flex items-baseline gap-2 text-label-sm text-foreground"

function mensaje(cause: unknown, fallback: string) {
  return describeSupabaseError(cause, fallback)
}

/** Pasos de la tarjeta: marcar, quitar y agregar sin salir de la ficha. */
export function KanbanChecklist({ tarjeta, pasos, onAgregar, onMarcar, onEliminar }: {
  tarjeta: KanbanTarjeta
  pasos: KanbanPaso[]
  onAgregar: (texto: string) => Promise<void>
  onMarcar: (paso: KanbanPaso, hecho: boolean) => void
  onEliminar: (paso: KanbanPaso) => void
}) {
  const [texto, setTexto] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const hechos = pasos.filter(paso => paso.hecho).length
  const lleno = pasos.length >= MAX_PASOS

  async function agregar() {
    const limpio = normalizarTexto(texto)
    if (!limpio) return
    setSaving(true)
    try {
      await onAgregar(limpio)
      setTexto("")
      setError(null)
    } catch (cause) {
      setError(mensaje(cause, "No se pudo agregar el paso"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-labelledby="kanban-checklist" className="grid gap-2">
      <h3 id="kanban-checklist" className={SECTION_TITLE}>
        Checklist
        {pasos.length > 0 && <span className="text-body-sm font-normal tabular-nums text-muted-foreground">{hechos}/{pasos.length}</span>}
      </h3>
      {pasos.length > 0 && (
        <>
          <Progress value={(hechos / pasos.length) * 100} className="h-1" aria-label={`${hechos} de ${pasos.length} pasos`} />
          <ul className="grid">
            {pasos.map(paso => {
              const id = `kanban-paso-${paso.id}`
              return (
                <li key={paso.id} className="group flex min-h-(--control-height) items-center gap-3">
                  <Checkbox id={id} checked={paso.hecho} onCheckedChange={next => onMarcar(paso, next === true)} />
                  <label htmlFor={id}
                    className={cn("min-w-0 flex-1 cursor-pointer break-words py-1 text-body-md",
                      paso.hecho ? "text-muted-foreground line-through" : "text-foreground")}>
                    {paso.texto}
                  </label>
                  <Button type="button" variant="ghost" size="xs"
                    className="shrink-0 px-1 text-muted-foreground sm:opacity-0 sm:focus-visible:opacity-100 sm:group-hover:opacity-100"
                    aria-label={`Quitar paso ${paso.texto}`} onClick={() => onEliminar(paso)}>
                    <X aria-hidden="true" />
                  </Button>
                </li>
              )
            })}
          </ul>
        </>
      )}
      {!lleno && (
        <form className="flex gap-2" onSubmit={event => {
          event.preventDefault()
          void agregar()
        }}>
          <Label htmlFor={`kanban-nuevo-paso-${tarjeta.id}`} className="sr-only">Nuevo paso</Label>
          <Input id={`kanban-nuevo-paso-${tarjeta.id}`} placeholder="Agregar paso" autoComplete="off" maxLength={MAX_PASO}
            value={texto} onChange={event => setTexto(limpiarAlEscribir(event.target.value))} />
          <Button type="submit" variant="outline" className="shrink-0" disabled={saving || !texto.trim()} aria-busy={saving || undefined}>Agregar</Button>
        </form>
      )}
      {error && <p role="alert" className="text-body-sm text-destructive">{error}</p>}
    </section>
  )
}

/** Hilo breve en orden cronológico; cada quien puede borrar solo lo suyo. */
export function KanbanComentarios({ tarjeta, comentarios, miembros, userId, onComentar, onEliminar }: {
  tarjeta: KanbanTarjeta
  comentarios: KanbanComentario[]
  miembros: Map<string, KanbanMiembro>
  userId: string | null
  onComentar: (texto: string) => Promise<void>
  onEliminar: (comentario: KanbanComentario) => void
}) {
  const [texto, setTexto] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function publicar() {
    const limpio = normalizarTexto(texto, true)
    if (!limpio) return
    setSaving(true)
    try {
      await onComentar(limpio)
      setTexto("")
      setError(null)
    } catch (cause) {
      setError(mensaje(cause, "No se pudo publicar el comentario"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-labelledby="kanban-comentarios" className="grid gap-3">
      <h3 id="kanban-comentarios" className={SECTION_TITLE}>
        Comentarios
        {comentarios.length > 0 && <span className="text-body-sm font-normal tabular-nums text-muted-foreground">{comentarios.length}</span>}
      </h3>
      {comentarios.length > 0 && (
        <ul className="grid gap-3">
          {comentarios.map(comentario => {
            const autor = comentario.autor_id ? miembros.get(comentario.autor_id) : undefined
            return (
              <li key={comentario.id} className="group flex gap-3">
                {autor ? <KanbanAvatar miembro={autor} rol="Autor" /> : <span className="size-6 shrink-0 rounded-full bg-secondary" aria-hidden="true" />}
                <div className="grid min-w-0 flex-1 gap-0.5">
                  <p className="flex flex-wrap items-baseline gap-x-2 text-body-sm">
                    <span aria-hidden="true" className="font-medium text-foreground">{autor?.nombre ?? "Usuario sin perfil"}</span>
                    <time dateTime={comentario.created_at} className="tabular-nums text-muted-foreground">{formatHace(comentario.created_at)}</time>
                  </p>
                  <p className="whitespace-pre-line break-words text-body-md text-foreground">{comentario.texto}</p>
                </div>
                {comentario.autor_id === userId && (
                  <Button type="button" variant="ghost" size="xs"
                    className="shrink-0 px-1 text-muted-foreground hover:text-destructive sm:opacity-0 sm:focus-visible:opacity-100 sm:group-hover:opacity-100"
                    aria-label="Eliminar mi comentario" onClick={() => onEliminar(comentario)}>
                    <Trash2 aria-hidden="true" />
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <form className="grid gap-2" onSubmit={event => {
        event.preventDefault()
        void publicar()
      }}>
        <Label htmlFor={`kanban-comentario-${tarjeta.id}`} className="sr-only">Nuevo comentario</Label>
        <Textarea id={`kanban-comentario-${tarjeta.id}`} rows={1} placeholder="Escribe un comentario"
          className="min-h-(--control-height) resize-none field-sizing-content" maxLength={MAX_COMENTARIO} value={texto}
          onChange={event => setTexto(limpiarAlEscribir(event.target.value, true))}
          onKeyDown={event => {
            // Ctrl/⌘ + Enter publica; Enter solo agrega una línea.
            if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
              event.preventDefault()
              void publicar()
            }
          }} />
        <Button type="submit" variant="outline" size="sm" className="justify-self-end" disabled={saving || !texto.trim()} aria-busy={saving || undefined}>
          Comentar
        </Button>
      </form>
      {error && <p role="alert" className="text-body-sm text-destructive">{error}</p>}
    </section>
  )
}
