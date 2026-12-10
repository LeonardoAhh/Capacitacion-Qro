"use client"

import { useState, type FormEvent } from "react"
import { DateTextInput } from "@/components/ui/date-text-input"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ModalViews } from "@/components/ui/modal-views"
import { MultiSelect } from "@/components/ui/multi-select"
import { ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { describeSupabaseError } from "@/lib/supabase/errors"
import {
  deadlineOptionLabel,
  FINDING_DATE_LABEL,
  FINDING_DEADLINES,
  findingDepartments,
  isFindingDateValid,
  reconcileResponsibles,
  responsibleOptionsFor,
  FINDING_STATUSES,
  isoWeek,
  MAX_FINDING_DESCRIPTION_LENGTH,
  MAX_FINDING_TITLE_LENGTH,
  type FindingDeadline,
  type FindingStatus,
} from "./finding-constraints"
import { useCatalogoOrganizacional } from "@/lib/hooks/useCatalogoOrganizacional"
import { FindingFileField } from "./finding-file-field"
import { createFinding } from "./findings-data"
import { notify } from "@/lib/notify"
import { hoyISO } from "@/lib/fechas"

/** Fotos del recorrido ya subidas a la bandeja: el hallazgo las usa sin volver a subirlas. */
export interface FindingFromCaptures {
  area: string
  dateIso: string
  /** Notas tomadas en piso (dictado o texto) para prellenar la descripción. */
  note?: string
  photos: { id: string; path: string; url: string }[]
}

interface CreateFindingDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreate: (week: number, year: number, findingId: string) => Promise<void>
  /** Desde Fotos del recorrido: departamento, responsable, fecha y fotos llegan llenos en 1 paso. */
  fromCaptures?: FindingFromCaptures
}

export function CreateFindingDialog({ open, onOpenChange, onCreate, fromCaptures }: CreateFindingDialogProps) {
  const isFromCaptures = Boolean(fromCaptures)
  const { catalogo, loading: catalogoLoading } = useCatalogoOrganizacional()
  const jefes = catalogo.jefesPorDepartamento
  const departmentOptions = findingDepartments(jefes)
  // El área de las fotos ya es un departamento válido; si el catálogo aún carga, se conserva igual.
  const initialDepartments = fromCaptures && (catalogoLoading || departmentOptions.includes(fromCaptures.area)) ? [fromCaptures.area] : []
  // Si el departamento tiene un único jefe de área, lo preselecciona para evitar un clic repetitivo.
  const initialResponsibles = reconcileResponsibles(jefes, initialDepartments, [])
  const initialDescription = fromCaptures?.note?.trim().slice(0, MAX_FINDING_DESCRIPTION_LENGTH) ?? ""
  const initialDate = () => fromCaptures?.dateIso ?? hoyISO()
  const capturePhotos = fromCaptures?.photos ?? []
  const [departments, setDepartments] = useState(initialDepartments)
  const [responsibles, setResponsibles] = useState(initialResponsibles)
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState(initialDescription)
  const [status, setStatus] = useState<FindingStatus>("Abierto")
  const [deadline, setDeadline] = useState<FindingDeadline | "">("")
  // Casi siempre se captura el mismo día del recorrido: empieza en hoy (o el día de las fotos).
  const [dateIso, setDateIso] = useState(initialDate)
  const [images, setImages] = useState<File[]>([])
  const [submitted, setSubmitted] = useState(false)
  const [step, setStep] = useState<1 | 2 | 3>(1)
  // 1: avanza (entra desde la derecha); -1: regresa.
  const [direction, setDirection] = useState(1)
  const goTo = (next: 1 | 2 | 3) => {
    setSubmitted(false)
    setDirection(next > step ? 1 : -1)
    setStep(next)
  }
  const [saving, setSaving] = useState(false)

  const responsibleOptions = responsibleOptionsFor(jefes, departments)

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && saving) return
    if (!nextOpen) {
      setDepartments(initialDepartments)
      setResponsibles(initialResponsibles)
      setTitle("")
      setDescription(initialDescription)
      setStatus("Abierto")
      setDeadline("")
      setDateIso(initialDate())
      setImages([])
      setSubmitted(false)
      setStep(1)
    }
    onOpenChange(nextOpen)
  }

  const handleDepartmentsChange = (next: string[]) => {
    setDepartments(next)
    setResponsibles(current => reconcileResponsibles(jefes, next, current))
  }

  const handleSubmit = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault()
    if (saving) return
    setSubmitted(true)

    if (!isFromCaptures && step === 1) {
      if (!title.trim() || !description.trim()) {
        notify.error("Falta el título o la descripción")
        return
      }
      if (title.trim().length > MAX_FINDING_TITLE_LENGTH || description.length > MAX_FINDING_DESCRIPTION_LENGTH) {
        notify.error("El texto es demasiado largo")
        return
      }
      goTo(2)
      return
    }
    if (!isFromCaptures && step === 2) {
      if (!departments.length || !responsibles.length || !dateIso) {
        notify.error("Faltan datos del hallazgo", { description: "Departamento, responsable y fecha" })
        return
      }
      if (!isFindingDateValid(dateIso)) {
        notify.error("La fecha no puede ser posterior a hoy", { description: "Es el día en que se detectó" })
        return
      }
      goTo(3)
      return
    }

    if (!title.trim() || !description.trim()) {
      notify.error("Falta el título o la descripción")
      return
    }
    if (title.trim().length > MAX_FINDING_TITLE_LENGTH || description.length > MAX_FINDING_DESCRIPTION_LENGTH) {
      notify.error("El texto es demasiado largo")
      return
    }
    if (!departments.length || !responsibles.length || !dateIso) {
      notify.error("Faltan datos del hallazgo", { description: "Departamento, responsable y fecha" })
      return
    }
    if (!isFindingDateValid(dateIso)) {
      notify.error("La fecha no puede ser posterior a hoy", { description: "Es el día en que se detectó" })
      return
    }
    if (!deadline) {
      notify.error("Falta el plazo de atención")
      return
    }
    if (images.length + capturePhotos.length === 0) {
      notify.error("Agrega al menos una foto")
      return
    }

    setSaving(true)
    try {
      const findingId = await createFinding(
        {
          title: title.trim(),
          description: description.trim(),
          areas: departments,
          responsibles,
          date: dateIso,
          status,
          deadline,
        },
        images,
        capturePhotos.map((photo) => photo.path),
      )
      await onCreate(isoWeek(dateIso), Number(dateIso.slice(0, 4)), findingId)
      handleOpenChange(false)
    } catch (err) {
      notify.error(describeSupabaseError(err, "No se pudo guardar el hallazgo"))
    } finally {
      setSaving(false)
    }
  }

  const titleAndDescriptionFields = (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="finding-title">Título</Label>
          <span className="text-body-sm tabular-nums text-muted-foreground">{title.length}/{MAX_FINDING_TITLE_LENGTH}</span>
        </div>
        <Input
          id="finding-title"
          autoFocus={isFromCaptures}
          value={title}
          maxLength={MAX_FINDING_TITLE_LENGTH}
          disabled={saving}
          onChange={(event) => setTitle(event.target.value)}
          aria-invalid={submitted && (!title.trim() || title.trim().length > MAX_FINDING_TITLE_LENGTH)}
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="finding-description">Descripción</Label>
          <span className="text-body-sm tabular-nums text-muted-foreground">{description.length}/{MAX_FINDING_DESCRIPTION_LENGTH}</span>
        </div>
        <Textarea
          id="finding-description"
          value={description}
          maxLength={MAX_FINDING_DESCRIPTION_LENGTH}
          disabled={saving}
          onChange={(event) => setDescription(event.target.value)}
          aria-invalid={submitted && (!description.trim() || description.length > MAX_FINDING_DESCRIPTION_LENGTH)}
        />
      </div>
    </div>
  )

  const assignmentFields = (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="space-y-2">
        <Label htmlFor="finding-department">Departamentos</Label>
        <MultiSelect id="finding-department" options={departmentOptions} value={departments} loading={catalogoLoading}
          onValueChange={handleDepartmentsChange} disabled={saving} aria-invalid={submitted && !departments.length} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="finding-responsible">Responsables</Label>
        <MultiSelect id="finding-responsible" options={responsibleOptions} value={responsibles}
          onValueChange={setResponsibles} disabled={saving || !departments.length} aria-invalid={submitted && !responsibles.length} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="finding-status">Estado</Label>
        <Select value={status} onValueChange={(value) => setStatus(value as FindingStatus)} disabled={saving}>
          <SelectTrigger id="finding-status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent matchTriggerWidth>
            {FINDING_STATUSES.map((option) => (
              <SelectItem key={option} value={option}>{option}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label htmlFor="finding-date">{FINDING_DATE_LABEL}</Label>
        <DateTextInput
          id="finding-date"
          value={dateIso}
          disabled={saving}
          onValueChange={(nextIso) => setDateIso(nextIso)}
          aria-invalid={submitted && !isFindingDateValid(dateIso)}
        />
      </div>
    </div>
  )

  const deadlineField = (
    <div className="space-y-2">
      <Label htmlFor="finding-deadline">Plazo</Label>
      <Select value={deadline} onValueChange={(value) => setDeadline(value as FindingDeadline)} disabled={saving}>
        <SelectTrigger id="finding-deadline" aria-invalid={submitted && !deadline}>
          <SelectValue placeholder="Seleccionar plazo" />
        </SelectTrigger>
        <SelectContent matchTriggerWidth>
          {FINDING_DEADLINES.map((option) => <SelectItem key={option} value={option}>{deadlineOptionLabel(option, dateIso)}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )

  const captureStrip = capturePhotos.length > 0 && (
    <div className="space-y-2">
      <p className="text-label-sm text-foreground">Fotos del recorrido <span className="tabular-nums text-muted-foreground">· {capturePhotos.length}</span></p>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {capturePhotos.map((photo, index) => (
          <li key={photo.id}>
            {/* eslint-disable-next-line @next/next/no-img-element -- URL firmada temporal de Storage */}
            <img src={photo.url} alt={`Foto del recorrido ${index + 1}`} className="aspect-square w-full rounded-md border border-border bg-muted object-cover" />
          </li>
        ))}
      </ul>
    </div>
  )

  const isFinalStep = isFromCaptures || step === 3

  const dialogTitle = "Nuevo hallazgo"

  return (
    <ResponsiveShell open={open} onClose={() => handleOpenChange(false)} size="md" title={dialogTitle}
      description={isFromCaptures
        ? "Formulario en un paso para convertir fotos del recorrido en un hallazgo de Safe Walk."
        : "Formulario en tres pasos para registrar un hallazgo de Safe Walk."}>
      <ModalHeader title={dialogTitle} onClose={() => handleOpenChange(false)}
        step={isFromCaptures ? undefined : { current: step, total: 3 }} />
      {/* Cada paso entra deslizándose en el mismo modal (ModalViews), como los demás asistentes. */}
      <form id="create-finding-form" onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
        <ModalViews view={isFromCaptures ? "fotos" : `paso-${step}`} direction={direction} focusOnEnter={!isFromCaptures && step !== 1}>
          {isFromCaptures ? (
            <div className="space-y-5">
              {captureStrip}
              {titleAndDescriptionFields}
              {deadlineField}
              {assignmentFields}
            </div>
          ) : (
            <>
              {step === 1 ? (
                titleAndDescriptionFields
              ) : step === 2 ? (
                assignmentFields
              ) : (
                <div className="space-y-4">
                  {deadlineField}
                  {captureStrip}
                  <FindingFileField label="Imágenes del hallazgo" files={images}
                    onChange={(files) => setImages(files)} required existingCount={capturePhotos.length} disabled={saving} />
                </div>
              )}
            </>
          )}
        </ModalViews>
        {/* Enter en un campo envía el formulario. */}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
      <ModalFooter
        onCancel={() => { if (isFromCaptures || step === 1) handleOpenChange(false); else goTo(step === 3 ? 2 : 1) }}
        cancelLabel={isFromCaptures || step === 1 ? "Cancelar" : "Atrás"}
        onConfirm={() => void handleSubmit()}
        confirmLabel={isFinalStep ? "Crear hallazgo" : "Continuar"}
        saving={saving} />
    </ResponsiveShell>
  )
}
