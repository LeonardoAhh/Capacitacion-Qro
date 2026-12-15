"use client"

import { InlineError } from "@/components/ui/alert"
import { Field } from "@/components/ui/field"
import { useState } from "react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { YearChoice } from "@/components/ui/year-choice"
import { useDatosPorAnio } from "@/lib/hooks/useDatosPorAnio"
import { MESES } from "@/lib/plan-anual"
import { describeSupabaseError } from "@/lib/supabase/errors"

interface PlanAnualStartDialogProps {
  anios: number[]
  anioInicial: number
  preferredMonth: number
  /** Meses que ya están iniciados en el año elegido. */
  cargarIniciados: (anio: number) => Promise<number[]>
  onClose: () => void
  onStart: (anio: number, mes: number) => Promise<void>
}

export function PlanAnualStartDialog({ anios, anioInicial, preferredMonth, cargarIniciados, onClose, onStart }: PlanAnualStartDialogProps) {
  const [anio, setAnio] = useState(anioInicial)
  const iniciados = useDatosPorAnio(anio, cargarIniciados, "No se pudieron cargar los meses")
  const [elegido, setElegido] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const listo = iniciados.datos !== null
  const disponibles = MESES.map((_, index) => index + 1).filter(numero => iniciados.datos?.includes(numero) === false)
  // Conserva el mes elegido si sigue libre en el año; si no, el preferido o el primero libre.
  const preferido = elegido ?? preferredMonth
  const mes = disponibles.includes(preferido) ? preferido : disponibles[0] ?? null
  const error = iniciados.error ?? submitError

  function elegirAnio(valor: number) {
    setAnio(valor)
    setSubmitError(null)
  }

  async function handleStart() {
    if (mes === null) {
      setSubmitError("Selecciona un mes.")
      return
    }
    setSaving(true)
    setSubmitError(null)
    try {
      await onStart(anio, mes)
    } catch (cause) {
      setSubmitError(describeSupabaseError(cause, "No se pudo iniciar el mes"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <ResponsiveShell open onClose={onClose} size="sm" title="Iniciar mes">
      <ModalHeader title="Iniciar mes" subtitle={`Plan anual ${anio}`} onClose={onClose} />
      <ModalBody className="grid gap-4">
        <YearChoice id="plan-anio" years={anios} value={anio} onChange={elegirAnio} />
        <Field label={`Mes de ${anio}`} id="plan-mes" hint="El mes quedará listo para agregar cursos.">
          <Select value={mes === null ? "" : String(mes)} onValueChange={valor => setElegido(Number(valor))}
            disabled={!listo || disponibles.length === 0}>
            <SelectTrigger id="plan-mes">
              <SelectValue placeholder={!listo
                ? "Cargando meses"
                : `Todos los meses de ${anio} están iniciados`} />
            </SelectTrigger>
            <SelectContent>
              {disponibles.map(numero => (
                <SelectItem key={numero} value={String(numero)}>{MESES[numero - 1]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <InlineError>{error}</InlineError>
      </ModalBody>
      <ModalFooter onCancel={onClose} onConfirm={handleStart} confirmLabel="Iniciar mes" saving={saving} />
    </ResponsiveShell>
  )
}
