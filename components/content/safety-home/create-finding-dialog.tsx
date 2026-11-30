"use client"

import { useState, type FormEvent } from "react"
import { AutoHeight } from "@/components/ui/auto-height"
import { Button } from "@/components/ui/button"
import { DateTextInput } from "@/components/ui/date-text-input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { JEFES_DE_AREA_POR_DEPARTAMENTO } from "@/lib/catalogos/personal"
import { describeSupabaseError } from "@/lib/supabase/errors"
import {
  deadlineOptionLabel,
  FINDING_DATE_LABEL,
  FINDING_DEADLINES,
  FINDING_DEPARTMENTS,
  isFindingDateValid,
  FINDING_STATUSES,
  isoWeek,
  MAX_FINDING_DESCRIPTION_LENGTH,
  MAX_FINDING_TITLE_LENGTH,
  type FindingDeadline,
  type FindingStatus,
} from "./finding-constraints"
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

/** Si el departamento tiene un único jefe de área, lo preselecciona para evitar un clic repetitivo. */
function defaultResponsibleFor(department: string): string {
  if (!department) return ""
  const options = JEFES_DE_AREA_POR_DEPARTAMENTO[department] ?? []
  return options.length === 1 ? options[0] : ""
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
  const departments = FINDING_DEPARTMENTS
  const initialDepartment = fromCaptures && departments.includes(fromCaptures.area) ? fromCaptures.area : ""
  const initialResponsible = defaultResponsibleFor(initialDepartment)
  const initialDescription = fromCaptures?.note?.trim().slice(0, MAX_FINDING_DESCRIPTION_LENGTH) ?? ""
  const initialDate = () => fromCaptures?.dateIso ?? hoyISO()
  const capturePhotos = fromCaptures?.photos ?? []
  const [department, setDepartment] = useState(initialDepartment)
  const [responsible, setResponsible] = useState(initialResponsible)
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState(initialDescription)
  const [status, setStatus] = useState<FindingStatus>("Abierto")
  const [deadline, setDeadline] = useState<FindingDeadline | "">("")
  // Casi siempre se captura el mismo día del recorrido: empieza en hoy (o el día de las fotos).
  const [dateIso, setDateIso] = useState(initialDate)
  const [images, setImages] = useState<File[]>([])
  const [submitted, setSubmitted] = useState(false)
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [saving, setSaving] = useState(false)

  const responsibleOptions = department
    ? JEFES_DE_AREA_POR_DEPARTAMENTO[department] ?? []
    : []

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && saving) return
    if (!nextOpen) {
      setDepartment(initialDepartment)
      setResponsible(initialResponsible)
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

  const handleDepartmentChange = (value: string) => {
    setDepartment(value)
    setResponsible(defaultResponsibleFor(value))
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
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
      setSubmitted(false)
      setStep(2)
      return
    }
    if (!isFromCaptures && step === 2) {
      if (!department || !responsible || !dateIso) {
        notify.error("Falta departamento, responsable o fecha")
        return
      }
      if (!isFindingDateValid(dateIso)) {
        notify.error("La fecha no puede ser posterior a hoy", { description: "Es el día en que se detectó" })
        return
      }
      setSubmitted(false)
      setStep(3)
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
    if (!department || !responsible || !dateIso) {
      notify.error("Falta departamento, responsable o fecha")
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
          area: department,
          responsible,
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
        <Label htmlFor="finding-department">Departamento</Label>
        <Select value={department} onValueChange={handleDepartmentChange} disabled={saving}>
          <SelectTrigger id="finding-department" aria-invalid={submitted && !department}>
            <SelectValue placeholder="Seleccionar" />
          </SelectTrigger>
          <SelectContent matchTriggerWidth>
            {departments.map((item) => (
              <SelectItem key={item} value={item}>{item}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label htmlFor="finding-responsible">Responsable</Label>
        <Select value={responsible} onValueChange={(value) => setResponsible(value)} disabled={saving || !department}>
          <SelectTrigger id="finding-responsible" aria-invalid={submitted && !responsible}>
            <SelectValue placeholder="Seleccionar" />
          </SelectTrigger>
          <SelectContent matchTriggerWidth>
            {responsibleOptions.map((item) => (
              <SelectItem key={item} value={item}>{item}</SelectItem>
            ))}
          </SelectContent>
        </Select>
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

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="sm:max-w-xl"
        footer={
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => {
                if (isFromCaptures || step === 1) handleOpenChange(false)
                else {
                  setSubmitted(false)
                  setStep(step === 3 ? 2 : 1)
                }
              }}
            >
              {isFromCaptures || step === 1 ? "Cancelar" : "Atrás"}
            </Button>
            <Button type="submit" form="create-finding-form" loading={saving}>
              {isFinalStep ? "Crear hallazgo" : "Continuar"}
            </Button>
          </DialogFooter>
        }
      >
        <form id="create-finding-form" onSubmit={handleSubmit} className="space-y-6" noValidate>
          <DialogHeader className="flex-row items-center justify-between gap-3">
            <DialogTitle>Nuevo hallazgo</DialogTitle>
            {!isFromCaptures && (
              <span className="shrink-0 text-body-sm tabular-nums text-muted-foreground" aria-live="polite">Paso {step} de 3</span>
            )}
            <DialogDescription className="sr-only">
              {isFromCaptures
                ? "Formulario en un paso para convertir fotos del recorrido en un hallazgo de Safe Walk."
                : "Formulario en tres pasos para registrar un hallazgo de Safe Walk."}
            </DialogDescription>
          </DialogHeader>

          {isFromCaptures ? (
            <div className="space-y-5">
              {captureStrip}
              {titleAndDescriptionFields}
              {deadlineField}
              {assignmentFields}
            </div>
          ) : (
            <AutoHeight>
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
            </AutoHeight>
          )}
        </form>
      </DialogContent>
    </Dialog>
  )
}
