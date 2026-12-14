"use client"

import { useId, useState } from "react"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import { useAutosave } from "@/lib/hooks/useAutosave"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ModalBody, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { SaveStatus } from "@/components/ui/save-status"
import { TIPOS_CURSOS } from "@/lib/catalogo"
import type { Course } from "@/lib/hooks"

type DatosCurso = { name: string; tipo: string; duration_hours: number | null }

export interface CapEditCourseDialogProps {
  course: Course | null
  open: boolean
  onClose: () => void
  /** Cada cambio se guarda solo; `true` si se guardó. */
  onSave: (id: string, data: DatosCurso) => Promise<boolean>
}

/** Ficha de un curso del catálogo: como las demás fichas, se guarda sola y el título es el curso. */
export function CapEditCourseDialog({ course, open, onClose, onSave }: CapEditCourseDialogProps) {
  const nameId = useId()
  const typeId = useId()
  const durationId = useId()
  const durationHintId = useId()
  const [name, setName] = useState('')
  const [tipo, setTipo] = useState<string>('INDUCCIÓN')
  const [duration, setDuration] = useState('')
  const [error, setError] = useState<string | null>(null)
  const autosave = useAutosave<DatosCurso>(data => course ? onSave(course.id, data) : Promise.resolve(false))

  // Al abrir (o cambiar de curso con el diálogo abierto) el formulario parte del curso.
  useAlCambiar(open ? course : null, (abierto) => {
    if (abierto) {
      setName(abierto.name)
      setTipo(abierto.tipo ?? 'INDUCCIÓN')
      setDuration(abierto.duration_hours != null ? String(abierto.duration_hours) : '')
      setError(null)
      autosave.reset()
    }
  })

  const cambiar = (siguiente: { name: string; tipo: string; duration: string }) => {
    if (!siguiente.name.trim()) { setError('Falta el nombre del curso'); autosave.reset(); return }
    let durationHours: number | null = null
    if (siguiente.duration.trim() !== '') {
      const n = Number(siguiente.duration.replace(',', '.'))
      if (!Number.isFinite(n) || n <= 0) { setError('La duración debe ser mayor a 0'); autosave.reset(); return }
      durationHours = Math.round(n * 100) / 100
    }
    setError(null)
    autosave.schedule({ name: siguiente.name, tipo: siguiente.tipo, duration_hours: durationHours })
  }

  const cerrar = () => {
    void autosave.flush()
    onClose()
  }

  const titulo = course?.name ?? 'Curso'

  return (
    <ResponsiveShell open={open} onClose={cerrar} size="xs" title={titulo}>
      <ModalHeader title={titulo} onClose={cerrar}
        aside={<SaveStatus status={error ? 'error' : autosave.status} error={error ?? undefined} />} />

      <ModalBody className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor={nameId}>Nombre del curso</Label>
            <Input
              id={nameId}
              data-testid="edit-course-name-input"
              value={name}
              onChange={e => { setName(e.target.value); cambiar({ name: e.target.value, tipo, duration }) }}
            />
          </div>

          {/* Tipo y duración en una fila. */}
          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
            <div className="min-w-0 space-y-2">
              <Label id={typeId}>Tipo de curso</Label>
              <Select value={tipo} onValueChange={valor => { setTipo(valor); cambiar({ name, tipo: valor, duration }) }}>
                <SelectTrigger data-testid="edit-course-tipo-select" aria-labelledby={typeId}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent matchTriggerWidth>
                  {TIPOS_CURSOS.map(t => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="min-w-0 space-y-2">
              <Label htmlFor={durationId}>Duración (horas)</Label>
              <Input
                id={durationId}
                data-testid="edit-course-duration-input"
                type="number"
                inputMode="decimal"
                step="0.25"
                min="0"
                placeholder="Opcional"
                value={duration}
                aria-describedby={durationHintId}
                onChange={e => { setDuration(e.target.value); cambiar({ name, tipo, duration: e.target.value }) }}
              />
              {/* El texto de ejemplo desaparece al escribir: la explicación queda para lectores de pantalla. */}
              <p id={durationHintId} className="sr-only">
                Déjala vacía si el curso no cuenta en las horas de capacitación.
              </p>
            </div>
          </div>
      </ModalBody>
    </ResponsiveShell>
  )
}
