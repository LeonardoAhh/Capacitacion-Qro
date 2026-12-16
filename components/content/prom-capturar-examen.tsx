"use client"

import { useRef, useState } from "react"
import { BadgeAlert, ClipboardCheck, Trash2 } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { DateTextInput } from "@/components/ui/date-text-input"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ModalBody, ModalFooter } from "@/components/ui/responsive-shell"
import { EXAM_DIALOG_COPY, formatPromotionDate, todayAsLocalDate } from "@/lib/promociones/dialog-config"
import type { EmpleadoPromocion, ExamenPromocionInput } from "@/lib/promociones/types"
import { calcularDesbloqueoExamen } from "@/lib/promociones/utils"
import { notify } from "@/lib/notify"
import { describeSupabaseError } from "@/lib/supabase/errors"

type ErrorField = "date" | "score" | null

/** Vista "Capturar examen" de la ficha, para quien todavía no puede registrar la promoción. */
export function PromCapturarExamen({ empleado, isReadOnly, onAtras, onBorrar, onGuardar }: {
  empleado: EmpleadoPromocion
  isReadOnly: boolean
  onAtras: () => void
  /** Pasa a la vista de confirmación para borrar. */
  onBorrar: () => void
  onGuardar: (datos: ExamenPromocionInput) => Promise<void>
}) {
  const fechaDesbloqueo = calcularDesbloqueoExamen(empleado)
  const [fechaExamen, setFechaExamen] = useState(empleado.fechaExamenGuardada || todayAsLocalDate())
  const [calExamen, setCalExamen] = useState(empleado.calificacionExamen != null ? String(empleado.calificacionExamen) : "")
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<{ field: ErrorField; message: string } | null>(null)
  const dateRef = useRef<HTMLInputElement>(null)
  const scoreRef = useRef<HTMLInputElement>(null)
  const disabled = guardando || isReadOnly || !!fechaDesbloqueo

  function fallar(field: ErrorField, message: string, ref: React.RefObject<HTMLInputElement | null>) {
    setError({ field, message })
    ref.current?.focus()
  }

  async function guardar() {
    if (disabled) return
    const calificacion = Number(calExamen)
    if (!fechaExamen) return fallar("date", EXAM_DIALOG_COPY.missingDate, dateRef)
    if (fechaExamen <= empleado.fechaIngresoPuesto) return fallar("date", EXAM_DIALOG_COPY.invalidDate, dateRef)
    if (calExamen === "" || !Number.isFinite(calificacion) || calificacion < 0 || calificacion > 100) {
      return fallar("score", EXAM_DIALOG_COPY.invalidScore, scoreRef)
    }

    setError(null)
    setGuardando(true)
    try {
      await onGuardar({
        fechaExamen,
        calExamen: calificacion,
        intentosPrevios: empleado.intentosExamen,
        nuevoIntento: empleado.calificacionExamen == null || fechaExamen !== empleado.fechaExamenGuardada,
      })
      onAtras()
    } catch (cause: unknown) {
      notify.error(describeSupabaseError(cause, EXAM_DIALOG_COPY.saveError))
    } finally {
      setGuardando(false)
    }
  }

  const errorDe = (field: ErrorField) => (error?.field === field ? error.message : undefined)
  const minimo = empleado.regla?.minCalificacionExamen

  return <>
    <ModalBody>
      <form id="prom-examen-form" noValidate className="space-y-4" onSubmit={event => { event.preventDefault(); void guardar() }}>
        {fechaDesbloqueo && (
          <Alert variant="destructive">
            <BadgeAlert aria-hidden="true" className="size-4" />
            <AlertDescription>
              Límite de intentos agotado. Podrá presentar otra vez el {formatPromotionDate(fechaDesbloqueo)}.
            </AlertDescription>
          </Alert>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={EXAM_DIALOG_COPY.dateLabel} error={errorDe("date")}>
            <DateTextInput ref={dateRef} id="prom-examen-fecha" value={fechaExamen}
              onValueChange={fecha => { setFechaExamen(fecha); setError(null) }} disabled={disabled} />
          </Field>
          <Field label={EXAM_DIALOG_COPY.scoreLabel} error={errorDe("score")}
            hint={minimo != null ? `Mínima: ${minimo}` : undefined}>
            <Input ref={scoreRef} id="prom-examen-calificacion" type="number" min={0} max={100} step={0.01}
              inputMode="decimal" placeholder="0 a 100" value={calExamen}
              onChange={event => { setCalExamen(event.target.value); setError(null) }} disabled={disabled} />
          </Field>
        </div>
        <p className="text-body-sm text-muted-foreground">Intentos registrados: {empleado.intentosExamen ?? 0}</p>
      </form>
    </ModalBody>
    <ModalFooter
      onCancel={onAtras}
      cancelLabel="Atrás"
      onConfirm={() => void guardar()}
      confirmLabel="Guardar"
      confirmIcon={<ClipboardCheck aria-hidden="true" />}
      confirmDisabled={disabled}
      saving={guardando}
      secondaryAction={empleado.calificacionExamen != null && !isReadOnly ? {
        icon: <Trash2 aria-hidden="true" />,
        label: "Borrar",
        onClick: onBorrar,
        disabled: guardando,
        variant: "ghost",
        destructive: true,
      } : undefined}
    />
  </>
}
