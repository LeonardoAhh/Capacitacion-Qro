"use client"

import { useRef, useState } from "react"
import { ArrowUpRight } from "lucide-react"
import { DateTextInput } from "@/components/ui/date-text-input"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ModalBody, ModalFooter } from "@/components/ui/responsive-shell"
import { EXAM_DIALOG_COPY, PROMOTION_DIALOG_COPY, todayAsLocalDate } from "@/lib/promociones/dialog-config"
import type { EmpleadoPromocion, RegistrarPromocionInput } from "@/lib/promociones/types"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { notify } from "@/lib/notify"
import { describeSupabaseError } from "@/lib/supabase/errors"

type ErrorField = "examDate" | "score" | "date" | null

/**
 * Vista "Registrar promoción" de la ficha: examen y cambio de puesto en un solo paso, cuando
 * Nóminas ya confirmó. Solo se abre si puedeRegistrarPromocion.
 */
export function PromRegistrar({ empleado, isReadOnly, onAtras, onRegistrar }: {
  empleado: EmpleadoPromocion
  isReadOnly: boolean
  onAtras: () => void
  /** Devuelve true si se guardó. */
  onRegistrar: (datos: RegistrarPromocionInput) => Promise<boolean>
}) {
  const pideExamen = empleado.regla?.minCalificacionExamen != null
  const examenCapturado = !!empleado.fechaExamenGuardada && empleado.fechaExamenGuardada > empleado.fechaIngresoPuesto
  const generadoVigente = !!empleado.fechaExamenGenerado && empleado.fechaExamenGenerado > empleado.fechaIngresoPuesto

  const [fechaExamen, setFechaExamen] = useState(
    examenCapturado ? empleado.fechaExamenGuardada! : generadoVigente ? empleado.fechaExamenGenerado! : todayAsLocalDate(),
  )
  const [calExamen, setCalExamen] = useState(
    examenCapturado && empleado.calificacionExamen != null ? String(empleado.calificacionExamen) : "",
  )
  const [fechaInicio, setFechaInicio] = useState(todayAsLocalDate)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<{ field: ErrorField; message: string } | null>(null)
  const examDateRef = useRef<HTMLInputElement>(null)
  const scoreRef = useRef<HTMLInputElement>(null)
  const dateRef = useRef<HTMLInputElement>(null)
  const disabled = guardando || isReadOnly

  function fallar(field: ErrorField, message: string, ref: React.RefObject<HTMLInputElement | null>) {
    setError({ field, message })
    ref.current?.focus()
  }

  async function registrar() {
    if (disabled) return
    const calificacion = Number(calExamen)
    if (pideExamen) {
      if (!fechaExamen) return fallar("examDate", EXAM_DIALOG_COPY.missingDate, examDateRef)
      if (fechaExamen <= empleado.fechaIngresoPuesto) return fallar("examDate", EXAM_DIALOG_COPY.invalidDate, examDateRef)
      if (calExamen === "" || !Number.isFinite(calificacion) || calificacion < 0 || calificacion > 100) {
        return fallar("score", EXAM_DIALOG_COPY.invalidScore, scoreRef)
      }
    }
    if (!fechaInicio) return fallar("date", PROMOTION_DIALOG_COPY.invalidDate, dateRef)

    setError(null)
    setGuardando(true)
    try {
      const guardado = await onRegistrar({
        fechaInicio,
        examen: pideExamen ? {
          fechaExamen,
          calExamen: calificacion,
          intentosPrevios: empleado.intentosExamen,
          nuevoIntento: empleado.calificacionExamen == null || fechaExamen !== empleado.fechaExamenGuardada,
        } : undefined,
      })
      if (guardado) onAtras()
    } catch (cause: unknown) {
      notify.error(describeSupabaseError(cause, PROMOTION_DIALOG_COPY.saveError))
    } finally {
      setGuardando(false)
    }
  }

  const errorDe = (field: ErrorField) => (error?.field === field ? error.message : undefined)

  return <>
    <ModalBody>
      <form id="prom-registrar-form" noValidate className="space-y-4" onSubmit={event => { event.preventDefault(); void registrar() }}>
        <p className="text-body-md text-muted-foreground">
          Pasa de {nombrePropio(empleado.puesto)} a <span className="text-foreground">{nombrePropio(empleado.regla?.promocionA ?? "")}</span>.
        </p>
        {pideExamen && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={EXAM_DIALOG_COPY.dateLabel} error={errorDe("examDate")}
              hint={!examenCapturado && generadoVigente ? PROMOTION_DIALOG_COPY.examDateFromHistory : undefined}>
              <DateTextInput ref={examDateRef} id="prom-registrar-fecha-examen" value={fechaExamen}
                onValueChange={fecha => { setFechaExamen(fecha); setError(null) }} disabled={disabled} />
            </Field>
            <Field label={EXAM_DIALOG_COPY.scoreLabel} error={errorDe("score")}
              hint={`Mínima: ${empleado.regla!.minCalificacionExamen}`}>
              <Input ref={scoreRef} id="prom-registrar-calificacion" type="number" min={0} max={100} step={0.01}
                inputMode="decimal" placeholder="0 a 100" value={calExamen}
                onChange={event => { setCalExamen(event.target.value); setError(null) }} disabled={disabled} />
            </Field>
          </div>
        )}
        <Field label={PROMOTION_DIALOG_COPY.dateLabel} error={errorDe("date")}
          hint={pideExamen ? PROMOTION_DIALOG_COPY.dateHint : undefined}>
          <DateTextInput ref={dateRef} id="prom-registrar-fecha-inicio" value={fechaInicio}
            onValueChange={fecha => { setFechaInicio(fecha); setError(null) }} disabled={disabled} />
        </Field>
      </form>
    </ModalBody>
    <ModalFooter
      onCancel={onAtras}
      cancelLabel="Atrás"
      onConfirm={() => void registrar()}
      confirmLabel={PROMOTION_DIALOG_COPY.confirmLabel}
      confirmIcon={<ArrowUpRight aria-hidden="true" />}
      confirmDisabled={isReadOnly}
      saving={guardando}
    />
  </>
}
