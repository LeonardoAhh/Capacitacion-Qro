"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useState } from "react"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { SaveStatus } from "@/components/ui/save-status"
import { useAutosave } from "@/lib/hooks/useAutosave"
import { ModalViews } from "@/components/ui/modal-views"
import type { PreguntaInsert } from "@/lib/hooks/useExamenes"
import { cn } from "@/lib/utils"
import { describeSupabaseError } from "@/lib/supabase/errors"

type Paso = 1 | 2 | 3
const OPCIONES = [
  { value: "a", field: "opcion_a", label: "Opción A" },
  { value: "b", field: "opcion_b", label: "Opción B" },
  { value: "c", field: "opcion_c", label: "Opción C" },
] as const
// Campo que recibe el foco al entrar a cada paso.
const PRIMER_CAMPO: Record<Paso, string> = { 1: "pregunta-departamento", 2: "pregunta-opcion_a", 3: "pregunta-respuesta-a" }

interface PreguntaExamenDialogProps {
  /** Pregunta a editar; sin ella, se crea una nueva. */
  initial: PreguntaInsert | null
  departamentos: readonly string[]
  readOnly: boolean
  onClose: () => void
  /** Alta: Guardar pregunta al final de los pasos. */
  onSave: (pregunta: PreguntaInsert) => Promise<void>
  /** Edición: cada cambio se guarda solo; `true` si se guardó. */
  onAutosave: (pregunta: PreguntaInsert) => Promise<boolean>
}

const EMPTY: PreguntaInsert = { departamento: "", pregunta: "", opcion_a: "", opcion_b: "", opcion_c: "", respuesta_correcta: "a" }

/**
 * Pregunta del banco. Crear es un asistente de 3 pasos; editar es una ficha (design.md): todo en
 * una vista, cada cambio se guarda solo y el título es la pregunta.
 */
export function PreguntaExamenDialog(props: PreguntaExamenDialogProps) {
  return props.initial ? <PreguntaFicha {...props} initial={props.initial} /> : <PreguntaAsistente {...props} />
}

/** Lo que falta para guardar, o null si la pregunta está completa. */
function problemaDe(form: PreguntaInsert): string | null {
  if (!form.departamento || !form.pregunta.trim()) return "Elige el departamento y escribe la pregunta."
  if (OPCIONES.some(({ field }) => !form[field].trim())) return "Escribe las tres opciones."
  return null
}

function PreguntaFicha({ initial, departamentos, readOnly, onClose, onAutosave }: PreguntaExamenDialogProps & { initial: PreguntaInsert }) {
  const [form, setForm] = useState<PreguntaInsert>(initial)
  const [error, setError] = useState<string | null>(null)
  const autosave = useAutosave<PreguntaInsert>(onAutosave)

  const update = (field: keyof PreguntaInsert, value: string) => {
    if (readOnly) return
    const siguiente = { ...form, [field]: value }
    setForm(siguiente)
    const problema = problemaDe(siguiente)
    setError(problema)
    if (problema) autosave.reset()
    else autosave.schedule(siguiente)
  }

  const cerrar = () => {
    void autosave.flush()
    onClose()
  }

  return (
    <ResponsiveShell open onClose={cerrar} size="md" title={initial.pregunta}>
      <ModalHeader title={initial.pregunta} onClose={cerrar}
        aside={readOnly ? undefined : <SaveStatus status={error ? "error" : autosave.status} error={error ?? undefined} />} />
      <ModalBody className="grid gap-4">
        <CamposPregunta form={form} departamentos={departamentos} update={update} />
        {OPCIONES.map(({ field, label }) => (
          <div key={field} className="space-y-2">
            <Label htmlFor={`pregunta-${field}`}>{label}</Label>
            <Textarea id={`pregunta-${field}`} rows={2} value={form[field]} disabled={readOnly}
              onChange={event => update(field, event.target.value)} />
          </div>
        ))}
        <RespuestaCorrecta form={form} update={update} />
      </ModalBody>
    </ResponsiveShell>
  )
}

function CamposPregunta({ form, departamentos, update }: {
  form: PreguntaInsert; departamentos: readonly string[]; update: (field: keyof PreguntaInsert, value: string) => void
}) {
  return <>
    <div className="space-y-2">
      <Label htmlFor="pregunta-departamento">Departamento</Label>
      <Select value={form.departamento} onValueChange={value => update("departamento", value)}>
        <SelectTrigger id="pregunta-departamento"><SelectValue placeholder="Falta el departamento" /></SelectTrigger>
        <SelectContent>
          {departamentos.map(dep => <SelectItem key={dep} value={dep}>{nombrePropio(dep)}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
    <div className="space-y-2">
      <Label htmlFor="pregunta-texto">Pregunta</Label>
      <Textarea id="pregunta-texto" rows={3} placeholder="Escribe la pregunta…" value={form.pregunta}
        onChange={event => update("pregunta", event.target.value)} />
    </div>
  </>
}

function RespuestaCorrecta({ form, update, legend }: {
  form: PreguntaInsert; update: (field: keyof PreguntaInsert, value: string) => void; legend?: string
}) {
  return (
    <fieldset className="grid gap-3">
      {legend && <legend className="mb-3 text-body-md text-foreground">{legend}</legend>}
      <p className="text-label-sm text-muted-foreground">Elige la respuesta correcta</p>
      <RadioGroup value={form.respuesta_correcta} onValueChange={value => update("respuesta_correcta", value)}>
        {OPCIONES.map(({ value, field, label }) => {
          const checked = form.respuesta_correcta === value
          return (
            <Label key={value} htmlFor={`pregunta-respuesta-${value}`}
              className={cn("flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2.5 transition-colors hover:bg-row-hover",
                checked && "border-primary bg-muted/50")}>
              <RadioGroupItem id={`pregunta-respuesta-${value}`} value={value} className="mt-0.5" />
              <span className="min-w-0 space-y-0.5">
                <span className="block text-label-sm text-foreground">{label}</span>
                <span className="block break-words text-body-sm font-normal text-muted-foreground">{form[field]}</span>
              </span>
            </Label>
          )
        })}
      </RadioGroup>
    </fieldset>
  )
}

function PreguntaAsistente({ departamentos, readOnly, onClose, onSave }: PreguntaExamenDialogProps) {
  const title = "Nueva pregunta"
  const [step, setStep] = useState<Paso>(1)
  // 1: avanza (entra desde la derecha); -1: regresa.
  const [direction, setDirection] = useState(1)
  const [form, setForm] = useState<PreguntaInsert>(EMPTY)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)


  const update = (field: keyof PreguntaInsert, value: string) => {
    setForm(current => ({ ...current, [field]: value }))
    setError(null)
  }

  const goTo = (next: Paso) => { setError(null); setDirection(next > step ? 1 : -1); setStep(next) }

  const handleContinue = () => {
    const problema = problemaDe(form)
    if (step === 1 && problema?.startsWith("Elige")) return setError(problema)
    if (step === 2 && problema) return setError(problema)
    goTo(step === 1 ? 2 : 3)
  }

  const handleSave = async () => {
    setSaving(true)
    setError(null)
    try {
      await onSave(form)
    } catch (cause) {
      setError(describeSupabaseError(cause, "No se pudo guardar la pregunta"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <ResponsiveShell open onClose={onClose} size="md" title={title}>
      <ModalHeader title={title} step={{ current: step, total: 3 }} onClose={onClose} />
      {/* Asistente en el mismo modal: el paso vive en el encabezado y cada vista entra deslizándose (ModalViews).
          Al abrir, el foco va al título del modal; al cambiar de paso, a su primer campo. */}
      <ModalViews view={`paso-${step}`} direction={direction} focusOnEnter={false}
        onEnter={() => document.getElementById(PRIMER_CAMPO[step])?.focus()}>
      <div className="grid gap-5">

        {step === 1 && <div className="grid gap-4">
          <CamposPregunta form={form} departamentos={departamentos} update={update} />
        </div>}

        {step === 2 && <div className="grid gap-4">
          {OPCIONES.map(({ field, label }) => (
            <div key={field} className="space-y-2">
              <Label htmlFor={`pregunta-${field}`}>{label}</Label>
              <Textarea id={`pregunta-${field}`} rows={2} placeholder={`Texto de la ${label.toLowerCase()}`} value={form[field]}
                onChange={event => update(field, event.target.value)} />
            </div>
          ))}
        </div>}

        {step === 3 && <RespuestaCorrecta form={form} update={update} legend={form.pregunta} />}

        {error && <p role="alert" className="-mt-2 text-body-sm text-destructive">{error}</p>}
      </div>
      </ModalViews>
      <ModalFooter onCancel={step === 1 ? onClose : () => goTo(step === 3 ? 2 : 1)}
        cancelLabel={step === 1 ? "Cancelar" : "Atrás"}
        onConfirm={step === 3 ? handleSave : handleContinue}
        confirmLabel={step === 3 ? "Guardar pregunta" : "Continuar"}
        saving={saving} confirmDisabled={step === 3 && readOnly} />
    </ResponsiveShell>
  )
}
