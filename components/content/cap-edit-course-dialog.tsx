"use client"

import { useId, useState } from "react"
import { Trash2 } from "lucide-react"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import { useAutosave } from "@/lib/hooks/useAutosave"
import { Input } from "@/components/ui/input"
import { Field } from "@/components/ui/field"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ModalViews } from "@/components/ui/modal-views"
import { ModalFooter } from "@/components/ui/responsive-shell"
import { FichaLateral } from "@/components/content/ficha-lateral"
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
  /** Si se pasa, muestra Eliminar en el pie con confirmación dentro de la misma ficha. */
  onDelete?: () => Promise<boolean>
}

/** Ficha de un curso del catálogo: como las demás fichas, se guarda sola y el título es el curso. */
export function CapEditCourseDialog({ course, open, onClose, onSave, onDelete }: CapEditCourseDialogProps) {
  const nameId = useId()
  const typeId = useId()
  const durationId = useId()
  const durationHintId = useId()
  const [name, setName] = useState('')
  const [tipo, setTipo] = useState<string>('INDUCCIÓN')
  const [duration, setDuration] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [vista, setVista] = useState<'form' | 'eliminar'>('form')
  const [eliminando, setEliminando] = useState(false)
  const autosave = useAutosave<DatosCurso>(data => course ? onSave(course.id, data) : Promise.resolve(false))

  // Al abrir (o cambiar de curso con la ficha abierta) el formulario parte del curso; lo pendiente del anterior se guarda ya.
  useAlCambiar(open ? course : null, (abierto) => {
    if (abierto) {
      void autosave.flush()
      setName(abierto.name)
      setTipo(abierto.tipo ?? 'INDUCCIÓN')
      setDuration(abierto.duration_hours != null ? String(abierto.duration_hours) : '')
      setError(null)
      setVista('form')
      setEliminando(false)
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

  const confirmarEliminar = async () => {
    if (!onDelete || eliminando) return
    autosave.reset()
    setEliminando(true)
    await onDelete()
    setEliminando(false)
  }

  const titulo = vista === 'eliminar' ? '¿Eliminar curso?' : course?.name ?? 'Curso'

  return (
    <FichaLateral open={open} titulo={titulo} onClose={cerrar}
      aside={vista === 'form' ? <SaveStatus status={error ? 'error' : autosave.status} error={error ?? undefined} /> : undefined}>

      <ModalViews view={vista} direction={vista === 'eliminar' ? 1 : -1} focusOnEnter={vista === 'eliminar'}>
        {vista === 'eliminar' ? (
          <p className="text-body-md text-muted-foreground">
            Se eliminará {course ? `«${course.name}»` : 'el curso'} del catálogo y de los puestos donde está asignado. El historial de calificaciones se conserva. No se puede deshacer.
          </p>
        ) : (
          <div className="space-y-4">
            <Field label="Nombre del curso">
              <Input
                id={nameId}
                data-testid="edit-course-name-input"
                value={name}
                onChange={e => { setName(e.target.value); cambiar({ name: e.target.value, tipo, duration }) }}
              />
            </Field>

            {/* Tipo y duración en una fila. */}
            <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
              <Field label="Tipo de curso" id={typeId}>
                <Select value={tipo} onValueChange={valor => { setTipo(valor); cambiar({ name, tipo: valor, duration }) }}>
                  <SelectTrigger id={typeId} data-testid="edit-course-tipo-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIPOS_CURSOS.map(t => (
                      <SelectItem key={t} value={t}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Duración (horas)">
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
              </Field>
              {/* El texto de ejemplo desaparece al escribir: la explicación queda para lectores de pantalla. */}
              <p id={durationHintId} className="sr-only">
                Déjala vacía si el curso no cuenta en las horas de capacitación.
              </p>
            </div>
          </div>
        )}
      </ModalViews>

      {vista === 'eliminar' ? (
        <ModalFooter onCancel={() => setVista('form')} cancelLabel="Atrás" onConfirm={() => void confirmarEliminar()}
          confirmLabel="Eliminar" confirmVariant="destructive" saving={eliminando} />
      ) : onDelete ? (
        <ModalFooter secondaryAction={{ label: 'Eliminar', icon: <Trash2 aria-hidden="true" />, onClick: () => setVista('eliminar'), variant: 'ghost', destructive: true }} />
      ) : null}
    </FichaLateral>
  )
}
