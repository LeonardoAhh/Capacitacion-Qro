"use client"

import { useState } from "react"
import { Trash2 } from "lucide-react"
import { DateTextInput } from "@/components/ui/date-text-input"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ModalViews } from "@/components/ui/modal-views"
import { MultiSelect } from "@/components/ui/multi-select"
import { ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { SaveStatus } from "@/components/ui/save-status"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { isoATexto, textoAISO } from "@/lib/fechas"
import { useAutosave } from "@/lib/hooks/useAutosave"
import {
  deadlineOptionLabel,
  FINDING_DATE_LABEL,
  FINDING_DEADLINES,
  findingDepartments,
  FINDING_STATUSES,
  isFindingDateValid,
  isoWeek,
  MAX_FINDING_DESCRIPTION_LENGTH,
  MAX_FINDING_TITLE_LENGTH,
  reconcileResponsibles,
  responsibleOptionsFor,
  type FindingDeadline,
  type FindingPreview,
  type FindingStatus,
} from "./finding-constraints"
import { useCatalogoOrganizacional } from "@/lib/hooks/useCatalogoOrganizacional"
import { FindingPhotosEditor } from "./finding-photos-editor"

type EditView = 1 | 2 | 3 | "delete"

interface FindingForm {
  title: string
  description: string
  areas: string[]
  responsibles: string[]
  status: FindingStatus
  deadline: FindingDeadline | ""
  dateIso: string
}

const formDe = (finding: FindingPreview): FindingForm => ({
  title: finding.title,
  description: finding.description,
  areas: finding.areas,
  responsibles: finding.responsibles,
  status: finding.status,
  deadline: finding.deadline ?? "",
  dateIso: textoAISO(finding.date) ?? "",
})

/** Lo que impide guardar, o null si el hallazgo está completo. */
function faltaEn(form: FindingForm): string | null {
  if (!form.title.trim()) return "Falta el título"
  if (!form.description.trim()) return "Falta la descripción"
  if (!form.areas.length) return "Falta el departamento"
  if (!form.responsibles.length) return "Falta el responsable"
  if (!form.dateIso || !isFindingDateValid(form.dateIso)) return "La fecha no puede ser posterior a hoy"
  return null
}

const hallazgoDe = (finding: FindingPreview, form: FindingForm): FindingPreview => ({
  ...finding,
  title: form.title.trim(),
  description: form.description.trim(),
  areas: form.areas,
  responsibles: form.responsibles,
  status: form.status,
  deadline: form.deadline || null,
  date: isoATexto(form.dateIso),
  week: isoWeek(form.dateIso),
  year: Number(form.dateIso.slice(0, 4)),
})

const depthOf = (view: EditView) => (view === "delete" ? 4 : view)

/**
 * Edición de hallazgo en asistente de 3 pasos sin scroll (mismo flujo que Crear):
 * 1) Título y descripción, 2) Asignación, estado, fecha y plazo, 3) Fotografías.
 * Los campos se guardan solos tras una pausa y Eliminar entra como vista de confirmación.
 */
export function FindingRecord({ finding, open, onClose, onSave, onDelete, onPhotosChanged }: {
  finding: FindingPreview | null
  open: boolean
  onClose: () => void
  /** Guarda sin aviso de éxito; devuelve false si falló (y ya avisó el error). */
  onSave: (finding: FindingPreview) => Promise<boolean>
  /** Borra el hallazgo y sus evidencias; devuelve false si falló (y ya avisó el error). */
  onDelete: (finding: FindingPreview) => Promise<boolean>
  /** Recarga las fotografías del hallazgo tras agregar, cambiar o borrar una. */
  onPhotosChanged: () => Promise<void>
}) {
  const { catalogo, loading: catalogoLoading } = useCatalogoOrganizacional()
  const jefes = catalogo.jefesPorDepartamento
  const [form, setForm] = useState<FindingForm | null>(() => finding && formDe(finding))
  const [falta, setFalta] = useState<string | null>(null)
  const [view, setView] = useState<EditView>(1)
  const [direction, setDirection] = useState(1)
  const [deleting, setDeleting] = useState(false)
  const autosave = useAutosave<FindingPreview>(onSave)

  // Cada apertura parte del paso 1 con los datos actuales del hallazgo.
  const [openedFor, setOpenedFor] = useState<string | null>(open ? finding?.id ?? null : null)
  const currentKey = open ? finding?.id ?? null : null
  if (currentKey !== openedFor) {
    setOpenedFor(currentKey)
    if (open && finding) {
      setForm(formDe(finding))
      setFalta(null)
      setView(1)
      setDirection(1)
      setDeleting(false)
      autosave.reset()
    }
  }

  if (!finding || !form) return null

  const go = (next: EditView) => {
    setDirection(depthOf(next) >= depthOf(view) ? 1 : -1)
    setView(next)
  }

  const change = (next: FindingForm) => {
    setForm(next)
    const motivo = faltaEn(next)
    setFalta(motivo)
    // Incompleto no se guarda: los campos son obligatorios.
    if (motivo) autosave.reset()
    else autosave.schedule(hallazgoDe(finding, next))
  }
  const set = <K extends keyof FindingForm>(key: K, value: FindingForm[K]) => change({ ...form, [key]: value })

  const close = () => {
    if (deleting) return
    void autosave.flush()
    onClose()
  }

  const confirmDelete = async () => {
    if (deleting) return
    autosave.reset()
    setDeleting(true)
    const removed = await onDelete(finding).catch(() => false)
    setDeleting(false)
    if (removed) onClose()
  }

  const headerTitle = view === "delete" ? "¿Borrar hallazgo?" : (finding.title || "Hallazgo")
  const stepInfo = typeof view === "number" ? { current: view, total: 3 } : undefined

  return (
    <ResponsiveShell
      open={open}
      onClose={close}
      size="md"
      title={headerTitle}
      description="Asistente en tres pasos para editar los datos y fotografías del hallazgo."
    >
      <ModalHeader
        title={headerTitle}
        step={stepInfo}
        aside={view !== "delete" ? <SaveStatus status={falta ? "error" : autosave.status} error={falta ?? undefined} /> : undefined}
        onClose={close}
      />

      <ModalViews view={`vista-${view}`} direction={direction} focusOnEnter={view !== 1}>
        {view === 1 && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="finding-record-title">Título</Label>
                <span className="text-body-sm tabular-nums text-muted-foreground">{form.title.length}/{MAX_FINDING_TITLE_LENGTH}</span>
              </div>
              <Input
                id="finding-record-title"
                value={form.title}
                maxLength={MAX_FINDING_TITLE_LENGTH}
                aria-invalid={!form.title.trim() || undefined}
                onChange={(event) => set("title", event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="finding-record-description">Descripción</Label>
                <span className="text-body-sm tabular-nums text-muted-foreground">{form.description.length}/{MAX_FINDING_DESCRIPTION_LENGTH}</span>
              </div>
              <Textarea
                id="finding-record-description"
                value={form.description}
                maxLength={MAX_FINDING_DESCRIPTION_LENGTH}
                aria-invalid={!form.description.trim() || undefined}
                onChange={(event) => set("description", event.target.value)}
              />
            </div>
          </div>
        )}

        {view === 2 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="finding-record-department">Departamentos</Label>
              <MultiSelect
                id="finding-record-department"
                options={findingDepartments(jefes)}
                value={form.areas}
                loading={catalogoLoading}
                aria-invalid={!form.areas.length || undefined}
                onValueChange={(next) => change({ ...form, areas: next, responsibles: reconcileResponsibles(jefes, next, form.responsibles) })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="finding-record-responsible">Responsables</Label>
              <MultiSelect
                id="finding-record-responsible"
                options={responsibleOptionsFor(jefes, form.areas)}
                value={form.responsibles}
                loading={catalogoLoading}
                disabled={!form.areas.length}
                aria-invalid={!form.responsibles.length || undefined}
                onValueChange={(next) => set("responsibles", next)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="finding-record-status">Estado</Label>
              <Select value={form.status} onValueChange={(value) => set("status", value as FindingStatus)}>
                <SelectTrigger id="finding-record-status"><SelectValue /></SelectTrigger>
                <SelectContent matchTriggerWidth>
                  {FINDING_STATUSES.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="finding-record-date">{FINDING_DATE_LABEL}</Label>
              <DateTextInput
                id="finding-record-date"
                value={form.dateIso}
                aria-invalid={!isFindingDateValid(form.dateIso) || undefined}
                onValueChange={(nextIso) => set("dateIso", nextIso)}
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="finding-record-deadline">Plazo</Label>
              <Select value={form.deadline} onValueChange={(value) => set("deadline", value as FindingDeadline)}>
                <SelectTrigger id="finding-record-deadline"><SelectValue placeholder="Seleccionar plazo" /></SelectTrigger>
                <SelectContent matchTriggerWidth>
                  {FINDING_DEADLINES.map((option) => <SelectItem key={option} value={option}>{deadlineOptionLabel(option, form.dateIso)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}

        {view === 3 && (
          <FindingPhotosEditor finding={finding} onChanged={onPhotosChanged} />
        )}

        {view === "delete" && (
          <p className="text-body-md text-muted-foreground">
            Se borrará «{finding.title}» y sus evidencias. No se puede deshacer.
          </p>
        )}
      </ModalViews>

      {view === 1 && (
        <ModalFooter
          secondaryAction={{
            label: "Eliminar",
            icon: <Trash2 aria-hidden="true" />,
            onClick: () => go("delete"),
            variant: "ghost",
            destructive: true,
          }}
          onConfirm={() => go(2)}
          confirmLabel="Continuar"
        />
      )}
      {view === 2 && (
        <ModalFooter
          onCancel={() => go(1)}
          cancelLabel="Atrás"
          onConfirm={() => go(3)}
          confirmLabel="Continuar"
        />
      )}
      {view === 3 && (
        <ModalFooter
          onCancel={() => go(2)}
          cancelLabel="Atrás"
          onConfirm={close}
          confirmLabel="Listo"
        />
      )}
      {view === "delete" && (
        <ModalFooter
          onCancel={() => go(1)}
          cancelLabel="Atrás"
          onConfirm={() => void confirmDelete()}
          confirmLabel="Eliminar"
          confirmVariant="destructive"
          confirmDisabled={deleting}
          saving={deleting}
        />
      )}
    </ResponsiveShell>
  )
}
