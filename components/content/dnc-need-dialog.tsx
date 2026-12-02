"use client"

import { useState } from "react"
import { ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { ModalViews } from "@/components/ui/modal-views"
import { DncNeedAuthorizationStep, DncNeedDetailsStep, DncNeedIdentityStep } from "@/components/content/dnc-need-steps"
import { aMayusculasDnc, CAMPOS_TEXTO_NECESIDAD, type DatosNecesidad, type DncCourse, type DncNecesidad, type DncPosition, type ProgramacionCurso } from "@/lib/dnc"
import { describeSupabaseError } from "@/lib/supabase/errors"

interface DncNeedDialogProps {
  necesidad: DncNecesidad | null
  /** Catálogo cargado una vez por la página y reutilizado en cada apertura. */
  cursos: DncCourse[]
  cursosLoading: boolean
  cursosError: string | null
  puestos: DncPosition[]
  departmentName: string
  /** Mes y tipo con los que el curso ya está en otras DNC del año, para proponerlos. */
  programacionDe: (courseId: string) => ProgramacionCurso | null
  onClose: () => void
  onSave: (datos: DatosNecesidad) => Promise<void>
}

const PROGRAMACION_INICIAL = { mes_sugerido: 1, tipo: "interno" } as const

/** Datos editables de una necesidad; los comparten el alta (asistente) y su ficha. */
export const formDeNecesidad = (necesidad: DncNecesidad | null): DatosNecesidad => ({
  necesidad: necesidad?.necesidad ?? "",
  course_id: necesidad?.course_id ?? "",
  position_ids: necesidad?.position_ids ?? [],
  funcion_actividad: necesidad?.funcion_actividad ?? "",
  motivo: necesidad?.motivo ?? "",
  beneficio: necesidad?.beneficio ?? "",
  mes_sugerido: necesidad?.mes_sugerido ?? PROGRAMACION_INICIAL.mes_sugerido,
  tipo: necesidad?.tipo ?? PROGRAMACION_INICIAL.tipo,
  autorizacion: necesidad?.autorizacion ?? null,
  motivo_no_autorizado: necesidad?.motivo_no_autorizado ?? "",
})

/** Validación por paso: identidad, justificación y autorización. Null si está completo. */
export const faltaIdentidad = (form: DatosNecesidad) =>
  !form.necesidad.trim() || !form.course_id || form.position_ids.length === 0
    ? "Indica la necesidad, el curso y al menos un puesto." : null
export const faltaJustificacion = (form: DatosNecesidad) =>
  [form.funcion_actividad, form.motivo, form.beneficio].some(value => !value.trim())
    ? "Completa la función, el motivo y el beneficio de la capacitación." : null
export const faltaAutorizacion = (form: DatosNecesidad) =>
  !form.autorizacion ? "Indica si la necesidad fue autorizada."
    : form.autorizacion === "no_autorizado" && !form.motivo_no_autorizado?.trim() ? "Indica el motivo por el que no se autorizó."
      : null

/** Texto en mayúsculas como en el formato impreso. */
export function valorNecesidad(field: keyof DatosNecesidad, value: string | number) {
  const isText = (CAMPOS_TEXTO_NECESIDAD as readonly string[]).includes(field)
  return isText && typeof value === "string" ? aMayusculasDnc(value) : value
}
type Paso = 1 | 2 | 3
// Campo que recibe el foco al entrar a cada paso.
const PRIMER_CAMPO: Record<Paso, string> = { 1: "dnc-necesidad", 2: "dnc-funcion", 3: "dnc-autorizacion-autorizado" }

export function DncNeedDialog({ necesidad, cursos, cursosLoading, cursosError, puestos, departmentName, programacionDe, onClose, onSave }: DncNeedDialogProps) {
  const [step, setStep] = useState<Paso>(1)
  // 1: avanza (entra desde la derecha); -1: regresa.
  const [direction, setDirection] = useState(1)
  const [form, setForm] = useState<DatosNecesidad>(() => formDeNecesidad(necesidad))
  // Al editar se respeta lo guardado; en una alta, mes y tipo siguen al curso hasta que se cambian a mano.
  const [programacionManual, setProgramacionManual] = useState(Boolean(necesidad))
  const programacion = form.course_id ? programacionDe(form.course_id) : null
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)


  function goTo(next: Paso) {
    setError(null)
    setDirection(next > step ? 1 : -1)
    setStep(next)
  }

  function update(field: keyof DatosNecesidad, value: string | number) {
    const next = valorNecesidad(field, value)
    // Al elegir curso, mes y tipo toman los de otras DNC (o vuelven a los iniciales si no hay).
    const sigueAlCurso = field === "course_id" && !programacionManual && typeof value === "string"
    const previa = sigueAlCurso ? programacionDe(value) : null
    if (field === "mes_sugerido" || field === "tipo") setProgramacionManual(true)
    setForm(current => ({
      ...current,
      [field]: next,
      ...(sigueAlCurso && { mes_sugerido: previa?.mes_sugerido ?? PROGRAMACION_INICIAL.mes_sugerido, tipo: previa?.tipo ?? PROGRAMACION_INICIAL.tipo }),
    }))
    setError(null)
  }

  function handleContinue() {
    const falta = faltaIdentidad(form)
    if (falta) { setError(falta); return }
    goTo(2)
  }

  function handleContinueDetails() {
    const falta = faltaJustificacion(form)
    if (falta) { setError(falta); return }
    goTo(3)
  }

  async function handleSave() {
    const falta = faltaAutorizacion(form)
    if (falta) { setError(falta); return }
    setSaving(true)
    setError(null)
    try {
      await onSave(form)
    } catch (cause) {
      setError(describeSupabaseError(cause, "No se pudo guardar la necesidad"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <ResponsiveShell open onClose={onClose} size="xl" title={necesidad ? "Editar necesidad" : "Agregar necesidad"}>
      <ModalHeader title={necesidad ? "Editar necesidad" : "Agregar necesidad"}
        step={{ current: step, total: 3 }}
        onClose={onClose} />
      {/* Asistente en el mismo modal: el paso vive en el encabezado y cada vista entra deslizándose (ModalViews).
          Al abrir, el foco va al título del modal; al cambiar de paso, a su primer campo. */}
      <ModalViews view={`paso-${step}`} direction={direction} focusOnEnter={false}
        onEnter={() => document.getElementById(PRIMER_CAMPO[step])?.focus()}>
          <div className="grid gap-5 dense:gap-4">
            {step === 1 ? (
              <DncNeedIdentityStep form={form} onChange={update} cursos={cursos} cursosLoading={cursosLoading}
                cursosError={cursosError} puestos={puestos} departmentName={departmentName}
                onPositionsChange={positionIds => {
                  setForm(current => ({ ...current, position_ids: positionIds }))
                  setError(null)
                }} />
            ) : step === 2
              ? <DncNeedDetailsStep form={form} onChange={update} programacion={programacion} />
              : <DncNeedAuthorizationStep form={form} onChange={update} />}
            {error && <p role="alert" className="-mt-2 text-body-sm text-destructive">{error}</p>}
          </div>
      </ModalViews>
      <ModalFooter onCancel={step === 1 ? onClose : () => goTo(step === 3 ? 2 : 1)}
        cancelLabel={step === 1 ? "Cancelar" : "Atrás"}
        onConfirm={step === 1 ? handleContinue : step === 2 ? handleContinueDetails : handleSave}
        confirmLabel={step === 3 ? "Guardar necesidad" : "Continuar"} saving={saving}
        confirmDisabled={step === 1 && (cursosLoading || Boolean(cursosError) || cursos.length === 0 || puestos.length === 0)} />
    </ResponsiveShell>
  )
}
