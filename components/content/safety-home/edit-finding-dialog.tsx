"use client"

import { useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { DateTextInput } from "@/components/ui/date-text-input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { MultiSelect } from "@/components/ui/multi-select"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { isoATexto, textoAISO } from "@/lib/fechas"
import { describeSupabaseError } from "@/lib/supabase/errors"
import type { FindingPreview } from "./finding-constraints"
import { updateFinding } from "./findings-data"
import {
  deadlineOptionLabel,
  FINDING_DATE_LABEL,
  FINDING_DEADLINES,
  FINDING_DEPARTMENTS,
  isFindingDateValid,
  reconcileResponsibles,
  responsibleOptionsFor,
  FINDING_STATUSES,
  MAX_FINDING_DESCRIPTION_LENGTH,
  MAX_FINDING_TITLE_LENGTH,
  type FindingDeadline,
  type FindingStatus,
} from "./finding-constraints"
import { notify } from "@/lib/notify"

interface Props {
  finding: FindingPreview
  onClose: () => void
  onSaved: (finding: FindingPreview) => Promise<void>
}

export function EditFindingDialog({ finding, onClose, onSaved }: Props) {
  const [title, setTitle] = useState(finding.title)
  const [description, setDescription] = useState(finding.description)
  const [areas, setAreas] = useState(finding.areas)
  const [responsibles, setResponsibles] = useState(finding.responsibles)
  const [status, setStatus] = useState<FindingStatus>(finding.status)
  const [deadline, setDeadline] = useState<FindingDeadline | "">(finding.deadline ?? "")
  const [dateIso, setDateIso] = useState(() => textoAISO(finding.date) ?? "")
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const responsibleOptions = responsibleOptionsFor(areas)

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return
    setSubmitted(true)

    if (!title.trim() || !description.trim() || !areas.length || !responsibles.length || !dateIso) {
      notify.error("Faltan datos o la fecha no es válida")
      return
    }
    if (!isFindingDateValid(dateIso)) {
      notify.error("La fecha no puede ser posterior a hoy", { description: "Es el día en que se detectó" })
      return
    }
    if (title.trim().length > MAX_FINDING_TITLE_LENGTH) {
      notify.error(`El título debe tener máximo ${MAX_FINDING_TITLE_LENGTH} caracteres.`)
      return
    }
    if (description.length > MAX_FINDING_DESCRIPTION_LENGTH) {
      notify.error(`La descripción debe tener máximo ${MAX_FINDING_DESCRIPTION_LENGTH} caracteres.`)
      return
    }
    setSaving(true)
    const updated: FindingPreview = {
      ...finding,
      title: title.trim(),
      description: description.trim(),
      areas,
      responsibles,
      status,
      deadline: deadline || null,
      date: isoATexto(dateIso),
    }
    try {
      await updateFinding(updated)
      await onSaved(updated)
      onClose()
    } catch (err) {
      notify.error(describeSupabaseError(err, "No se pudo guardar el hallazgo"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose() }}>
      <DialogContent size="md" footer={
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button type="submit" form="edit-finding-form" loading={saving}>Guardar cambios</Button>
        </DialogFooter>
      }>
        <form id="edit-finding-form" onSubmit={save} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>Editar hallazgo</DialogTitle>
            <DialogDescription className="sr-only">Actualiza los datos del hallazgo seleccionado.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="edit-finding-title">Título</Label>
              <span className="text-body-sm tabular-nums text-muted-foreground">{title.length}/{MAX_FINDING_TITLE_LENGTH}</span>
            </div>
            <Input id="edit-finding-title" value={title} maxLength={MAX_FINDING_TITLE_LENGTH} disabled={saving}
              aria-invalid={submitted && (!title.trim() || title.trim().length > MAX_FINDING_TITLE_LENGTH)}
              onChange={(event) => setTitle(event.target.value)} />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="edit-finding-description">Descripción</Label>
              <span className="text-body-sm tabular-nums text-muted-foreground">{description.length}/{MAX_FINDING_DESCRIPTION_LENGTH}</span>
            </div>
            <Textarea id="edit-finding-description" value={description} maxLength={MAX_FINDING_DESCRIPTION_LENGTH} disabled={saving}
              aria-invalid={submitted && (!description.trim() || description.length > MAX_FINDING_DESCRIPTION_LENGTH)}
              onChange={(event) => setDescription(event.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="edit-finding-department">Departamentos</Label>
              <MultiSelect id="edit-finding-department" options={FINDING_DEPARTMENTS} value={areas} disabled={saving}
                aria-invalid={submitted && !areas.length}
                onValueChange={(next) => { setAreas(next); setResponsibles(current => reconcileResponsibles(next, current)) }} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-finding-responsible">Responsables</Label>
              <MultiSelect id="edit-finding-responsible" options={responsibleOptions} value={responsibles}
                disabled={saving || !areas.length} aria-invalid={submitted && !responsibles.length}
                onValueChange={setResponsibles} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-finding-status">Estado</Label>
              <Select value={status} onValueChange={(value) => setStatus(value as FindingStatus)} disabled={saving}>
                <SelectTrigger id="edit-finding-status"><SelectValue /></SelectTrigger>
                <SelectContent matchTriggerWidth>
                  {FINDING_STATUSES.map((option) => (
                    <SelectItem key={option} value={option}>{option}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-finding-date">{FINDING_DATE_LABEL}</Label>
              <DateTextInput
                id="edit-finding-date"
                value={dateIso}
                disabled={saving}
                aria-invalid={submitted && !isFindingDateValid(dateIso)}
                onValueChange={(nextIso) => setDateIso(nextIso)}
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="edit-finding-deadline">Plazo</Label>
              <Select value={deadline} onValueChange={(value) => setDeadline(value as FindingDeadline)} disabled={saving}>
                <SelectTrigger id="edit-finding-deadline"><SelectValue placeholder="Seleccionar plazo" /></SelectTrigger>
                <SelectContent matchTriggerWidth>
                  {FINDING_DEADLINES.map((option) => <SelectItem key={option} value={option}>{deadlineOptionLabel(option, dateIso)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
