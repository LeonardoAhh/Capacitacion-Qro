"use client"

import { useId, useState } from "react"
import { DateTextInput } from "@/components/ui/date-text-input"
import { Label } from "@/components/ui/label"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import { notify } from "@/lib/notify"
import type { KanbanMiembro } from "@/lib/kanban"
import { asignarVacante } from "@/lib/reclutamiento/asignar-vacante"
import type { Vacante } from "@/lib/reclutamiento/vacantes"
import { nombrePropio } from "@/lib/texto/nombre-propio"

/** Asigna una vacante a una persona: crea su tarjeta en Reclutamiento › Kanban. */
export function AsignarVacanteDialog({ vacante, miembros, onClose, onAsignada }: {
  vacante: Vacante | null
  miembros: readonly KanbanMiembro[]
  onClose: () => void
  onAsignada: () => Promise<void>
}) {
  const id = useId()
  const [responsable, setResponsable] = useState("")
  const [limite, setLimite] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  useAlCambiar(vacante, actual => {
    if (!actual) return
    setResponsable("")
    setLimite("")
    setError(null)
  })

  async function asignar() {
    if (!vacante) return
    if (!responsable) { setError("Elige a quién se asigna"); return }
    setGuardando(true)
    const fallo = await asignarVacante(vacante, responsable, limite || null)
    setGuardando(false)
    if (fallo) { setError(fallo); return }
    notify.success("Vacante asignada", { description: "Ya está en Reclutamiento › Kanban" })
    await onAsignada()
    onClose()
  }

  const subtitulo = vacante ? `${nombrePropio(vacante.puesto)} · ${nombrePropio(vacante.area.name)} · faltan ${vacante.total}` : undefined

  return (
    <ResponsiveShell open={vacante !== null} onClose={onClose} size="sm" title="Asignar vacante" description={subtitulo}>
      <ModalHeader title="Asignar vacante" subtitle={subtitulo} onClose={onClose} />
      <ModalBody className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor={`${id}-responsable`}>Responsable</Label>
          <Select value={responsable} onValueChange={valor => { setResponsable(valor); setError(null) }}>
            <SelectTrigger id={`${id}-responsable`}><SelectValue placeholder="Selecciona" /></SelectTrigger>
            <SelectContent className="max-h-60">
              {miembros.map(m => <SelectItem key={m.user_id} value={m.user_id}>{m.nombre}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${id}-limite`}>Fecha límite <span className="font-normal text-muted-foreground">(opcional)</span></Label>
          <DateTextInput id={`${id}-limite`} value={limite} onValueChange={valor => { setLimite(valor); setError(null) }} />
        </div>
        {error && <p role="alert" className="text-body-sm text-destructive">{error}</p>}
      </ModalBody>
      <ModalFooter onCancel={onClose} onConfirm={() => void asignar()} confirmLabel="Asignar" saving={guardando} />
    </ResponsiveShell>
  )
}
