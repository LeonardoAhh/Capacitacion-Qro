"use client"

import { useState } from "react"
import { DateTextInput } from "@/components/ui/date-text-input"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { MultiSelect } from "@/components/ui/multi-select"
import { RecordDialog } from "@/components/ui/record-dialog"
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

/**
 * Ficha del hallazgo (RecordDialog, como la del empleado): los campos se guardan solos tras una
 * pausa y Eliminar va en el pie. La evidencia de cumplimiento y Cerrar/Reabrir siguen en el menú ⋮.
 */
export function FindingRecord({ finding, open, onClose, onSave, onDelete }: {
  finding: FindingPreview | null
  open: boolean
  onClose: () => void
  /** Guarda sin aviso de éxito; devuelve false si falló (y ya avisó el error). */
  onSave: (finding: FindingPreview) => Promise<boolean>
  /** Borra el hallazgo y sus evidencias; devuelve false si falló (y ya avisó el error). */
  onDelete: (finding: FindingPreview) => Promise<boolean>
}) {
  const { catalogo, loading: catalogoLoading } = useCatalogoOrganizacional()
  const jefes = catalogo.jefesPorDepartamento
  const [form, setForm] = useState<FindingForm | null>(() => finding && formDe(finding))
  const [falta, setFalta] = useState<string | null>(null)
  const autosave = useAutosave<FindingPreview>(onSave)

  // Cada apertura parte de los datos actuales del hallazgo.
  const [openedFor, setOpenedFor] = useState<string | null>(open ? finding?.id ?? null : null)
  const currentKey = open ? finding?.id ?? null : null
  if (currentKey !== openedFor) {
    setOpenedFor(currentKey)
    if (open && finding) {
      setForm(formDe(finding))
      setFalta(null)
      autosave.reset()
    }
  }

  if (!finding || !form) return null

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
    // Lo pendiente se guarda al cerrar, sin esperar la pausa.
    void autosave.flush()
    onClose()
  }

  return (
    <RecordDialog
      open={open}
      onClose={close}
      title={finding.title || "Hallazgo"}
      status={<SaveStatus status={falta ? "error" : autosave.status} error={falta ?? undefined} />}
      detail={(
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="finding-record-title">Título</Label>
              <span className="text-body-sm tabular-nums text-muted-foreground">{form.title.length}/{MAX_FINDING_TITLE_LENGTH}</span>
            </div>
            <Input id="finding-record-title" value={form.title} maxLength={MAX_FINDING_TITLE_LENGTH}
              aria-invalid={!form.title.trim() || undefined} onChange={(event) => set("title", event.target.value)} />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="finding-record-description">Descripción</Label>
              <span className="text-body-sm tabular-nums text-muted-foreground">{form.description.length}/{MAX_FINDING_DESCRIPTION_LENGTH}</span>
            </div>
            <Textarea id="finding-record-description" value={form.description} maxLength={MAX_FINDING_DESCRIPTION_LENGTH}
              aria-invalid={!form.description.trim() || undefined} onChange={(event) => set("description", event.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="finding-record-department">Departamentos</Label>
              <MultiSelect id="finding-record-department" options={findingDepartments(jefes)} value={form.areas} loading={catalogoLoading}
                aria-invalid={!form.areas.length || undefined}
                onValueChange={(next) => change({ ...form, areas: next, responsibles: reconcileResponsibles(jefes, next, form.responsibles) })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="finding-record-responsible">Responsables</Label>
              <MultiSelect id="finding-record-responsible" options={responsibleOptionsFor(jefes, form.areas)} value={form.responsibles} loading={catalogoLoading}
                disabled={!form.areas.length} aria-invalid={!form.responsibles.length || undefined}
                onValueChange={(next) => set("responsibles", next)} />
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
              <DateTextInput id="finding-record-date" value={form.dateIso}
                aria-invalid={!isFindingDateValid(form.dateIso) || undefined}
                onValueChange={(nextIso) => set("dateIso", nextIso)} />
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
        </div>
      )}
      remove={{
        title: "¿Borrar hallazgo?",
        description: <p>Se borrará «{finding.title}» y sus evidencias. No se puede deshacer.</p>,
        onConfirm: () => {
          // Lo que faltaba guardar ya no aplica: el hallazgo se va.
          autosave.reset()
          return onDelete(finding)
        },
      }}
    />
  )
}
