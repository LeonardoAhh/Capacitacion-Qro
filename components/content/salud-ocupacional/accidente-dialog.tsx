"use client"

import { useState } from "react"
import { DateTextInput } from "@/components/ui/date-text-input"
import { Label } from "@/components/ui/label"
import { ModalViews } from "@/components/ui/modal-views"
import { Textarea } from "@/components/ui/textarea"
import { ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { DESCRIPCION_ACCIDENTE_MAX, type Accidente, type DatosAccidente } from "@/lib/salud-ocupacional"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { FIELD } from "./accidente-campos"
import { AccidenteAtencion } from "./accidente-atencion"
import { AccidenteClasificacion } from "./accidente-clasificacion"
import { aDatos, errorDelPaso, FECHA_ACCIDENTE_LABEL, fechaAccidenteValida, formularioInicial, type FormularioAccidente, type Paso } from "./accidente-form"
import { EmpleadoSelect } from "./empleado-select"
import { notify } from "@/lib/notify"

// Campo que recibe el foco al entrar a cada paso.
const PRIMER_CAMPO: Record<Paso, string> = { 1: "accidente-fecha", 2: "accidente-severidad-alta", 3: "accidente-atencion-0" }

/** Paso "Accidente": cuándo, a quién y qué ocurrió. Lo comparten el registro y la ficha. */
export function AccidenteHecho({ form, cambiar, invalid, disabled }: {
  form: FormularioAccidente
  cambiar: <K extends keyof FormularioAccidente>(key: K, value: FormularioAccidente[K]) => void
  /** Marca en rojo los campos vacíos o inválidos. */
  invalid: boolean
  disabled?: boolean
}) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-[12rem_minmax(0,1fr)]">
        <div className={FIELD}>
          <Label htmlFor="accidente-fecha">{FECHA_ACCIDENTE_LABEL}</Label>
          <DateTextInput id="accidente-fecha" value={form.fecha} disabled={disabled}
            aria-invalid={invalid && !fechaAccidenteValida(form.fecha)}
            onValueChange={value => cambiar("fecha", value)} />
        </div>
        <div className={FIELD}>
          <Label htmlFor="accidente-colaborador">Colaborador <span className="font-normal text-muted-foreground">· por número de empleado</span></Label>
          <EmpleadoSelect id="accidente-colaborador" value={form.empleado}
            invalid={invalid && !form.empleado}
            onChange={value => cambiar("empleado", value)} />
        </div>
      </div>
      <div className={FIELD}>
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="accidente-descripcion">¿Qué ocurrió?</Label>
          <span className="text-body-sm tabular-nums text-muted-foreground">{form.descripcion.length}/{DESCRIPCION_ACCIDENTE_MAX}</span>
        </div>
        <Textarea id="accidente-descripcion" rows={3} value={form.descripcion} maxLength={DESCRIPCION_ACCIDENTE_MAX}
          disabled={disabled} aria-invalid={invalid && !form.descripcion.trim()}
          className="min-h-20 resize-none field-sizing-content"
          onChange={event => cambiar("descripcion", event.target.value)} />
      </div>
    </>
  )
}

/**
 * Registro de un accidente en tres pasos: qué pasó, cómo se clasifica
 * (severidad, riesgo de trabajo e incapacidad, reporte) y dónde se atendió, con su seguimiento.
 */
export function AccidenteDialog({ accidente, fecha, onClose, onSave }: {
  /** Al editar, el accidente guardado; al crear, null. */
  accidente: Accidente | null
  /** Día propuesto al crear. */
  fecha: string
  onClose: () => void
  /** Guarda en la base; si falla, el error sale en un toast. */
  onSave: (datos: DatosAccidente) => Promise<void>
}) {
  const [step, setStep] = useState<Paso>(1)
  // 1: avanza (entra desde la derecha); -1: regresa.
  const [direction, setDirection] = useState(1)
  const goTo = (next: Paso) => { setError(null); setDirection(next > step ? 1 : -1); setStep(next) }
  const [form, setForm] = useState<FormularioAccidente>(() => formularioInicial(accidente, fecha))
  const [error, setError] = useState<string | null>(null)
  const mostrarError = (mensaje: string) => {
    setError(mensaje)
    notify.error(mensaje)
  }
  const [saving, setSaving] = useState(false)
  // Mientras guarda, el modal no se cierra.
  const cerrar = () => { if (!saving) onClose() }
  const titulo = accidente ? "Editar accidente" : "Registrar accidente"


  function cambiar<K extends keyof FormularioAccidente>(key: K, value: FormularioAccidente[K]) {
    setForm(current => ({ ...current, [key]: value }))
    setError(null)
  }

  async function continuar() {
    if (saving) return
    const falta = errorDelPaso(form, step)
    if (falta) {
      mostrarError(falta)
      return
    }
    if (step < 3) {
      goTo((step + 1) as Paso)
      return
    }
    if (!form.empleado || !form.severidad) return
    setSaving(true)
    try {
      await onSave(aDatos(form, form.empleado, form.severidad))
    } catch (err) {
      mostrarError(describeSupabaseError(err, "No se pudo guardar el accidente"))
      setSaving(false)
    }
  }

  return (
    <ResponsiveShell open onClose={cerrar} size="md" title={titulo}>
      <ModalHeader title={titulo} step={{ current: step, total: 3 }} onClose={cerrar} />
      {/* Asistente en el mismo modal: el paso vive en el encabezado y cada vista entra deslizándose (ModalViews).
          Al abrir, el foco va al título del modal; al cambiar de paso, a su primer campo. */}
      <form className="flex min-h-0 flex-1 flex-col" onSubmit={event => { event.preventDefault(); void continuar() }}>
        <ModalViews view={`paso-${step}`} direction={direction} focusOnEnter={false}
          onEnter={() => document.getElementById(PRIMER_CAMPO[step])?.focus()}>
        <div className="grid gap-5">
        {step === 1 && <AccidenteHecho form={form} cambiar={cambiar} invalid={Boolean(error)} disabled={saving} />}

        {step === 2 && <AccidenteClasificacion form={form} cambiar={cambiar} />}
        {step === 3 && <AccidenteAtencion form={form} cambiar={cambiar} />}
        </div>
        </ModalViews>

      </form>
      <ModalFooter onCancel={step === 1 ? cerrar : () => goTo((step - 1) as Paso)}
        cancelLabel={step === 1 ? "Cancelar" : "Atrás"}
        onConfirm={() => void continuar()} saving={saving} confirmLabel={step === 3 ? (accidente ? "Guardar cambios" : "Registrar") : "Continuar"} />
    </ResponsiveShell>
  )
}
