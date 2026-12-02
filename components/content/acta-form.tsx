"use client"

import { DateTextInput } from "@/components/ui/date-text-input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { ACTA_ESTATUSES, type ActaEstatus, type ActaSeguimientoInsert } from "@/lib/hooks/useActasSeguimiento"
import { hoyISO } from "@/lib/fechas"
import { notify } from "@/lib/notify"

export function sentenceCase(value: string): string {
  return value.charAt(0) + value.slice(1).toLocaleLowerCase("es-MX")
}

export interface ActaFormState {
  fecha: string
  descripcion: string
  fecha_seguimiento: string
  estatus: ActaEstatus
}

export function blankActaForm(): ActaFormState {
  return { fecha: hoyISO(), descripcion: "", fecha_seguimiento: "", estatus: "ACTIVO" }
}

/** Registro nuevo de acta administrativa para `create` de useActasSeguimiento. */
export function actaNueva(numeroEmpleado: string, form: ActaFormState): ActaSeguimientoInsert {
  return {
    numero_empleado: numeroEmpleado,
    tipo: "ACTA ADMINISTRATIVA",
    fecha: form.fecha,
    descripcion: form.descripcion || null,
    fecha_seguimiento: form.fecha_seguimiento || null,
    estatus: form.estatus,
    created_by: null,
  }
}

/** Guarda el acta nueva y avisa; `true` si se guardó. */
export async function guardarActa(
  create: (data: ActaSeguimientoInsert) => Promise<{ success: boolean; error?: string }>,
  numeroEmpleado: string,
  form: ActaFormState,
): Promise<boolean> {
  if (!form.fecha) { notify.error("Falta la fecha"); return false }
  const result = await create(actaNueva(numeroEmpleado, form))
  if (!result.success) { notify.error(result.error ?? "No se pudo guardar"); return false }
  notify.success("Acta guardada")
  return true
}

export function EstatusSelect({ id, value, onChange, label }: { id?: string; value: ActaEstatus; onChange: (value: ActaEstatus) => void; label?: string }) {
  return <Select value={value} onValueChange={v => onChange(v as ActaEstatus)}>
    <SelectTrigger id={id} aria-label={label}><SelectValue /></SelectTrigger>
    <SelectContent>
      {ACTA_ESTATUSES.map(s => <SelectItem key={s} value={s}>{sentenceCase(s)}</SelectItem>)}
    </SelectContent>
  </Select>
}

/** Campos de un acta administrativa nueva (asistente de Incidencias). */
export function ActaForm({ formId, form, onChange, onSubmit }: {
  formId: string
  form: ActaFormState
  onChange: (update: (form: ActaFormState) => ActaFormState) => void
  onSubmit: () => void
}) {
  return (
    <form id={formId} onSubmit={event => { event.preventDefault(); onSubmit() }} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <Label htmlFor={`${formId}-fecha`}>Fecha <span aria-hidden="true">*</span><span className="sr-only"> (obligatoria)</span></Label>
          <DateTextInput id={`${formId}-fecha`} required value={form.fecha}
            onValueChange={fecha => onChange(f => ({ ...f, fecha }))} />
        </div>
        <div className="min-w-0 space-y-2">
          <Label htmlFor={`${formId}-fecha-seguimiento`}>Fecha de revisión</Label>
          <DateTextInput id={`${formId}-fecha-seguimiento`} value={form.fecha_seguimiento}
            onValueChange={fecha_seguimiento => onChange(f => ({ ...f, fecha_seguimiento }))} />
        </div>
        <div className="min-w-0 space-y-2">
          <Label htmlFor={`${formId}-estatus`}>Estatus</Label>
          <EstatusSelect id={`${formId}-estatus`} value={form.estatus} onChange={estatus => onChange(f => ({ ...f, estatus }))} />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${formId}-descripcion`}>Descripción o motivo</Label>
        <Textarea id={`${formId}-descripcion`} value={form.descripcion}
          onChange={e => onChange(f => ({ ...f, descripcion: e.target.value }))}
          placeholder="Describe brevemente el motivo o los compromisos acordados…" className="min-h-24" />
      </div>
    </form>
  )
}
