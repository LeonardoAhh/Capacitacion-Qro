"use client"

import { useCallback, useEffect, useId, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { CATEGORY_META } from "@/lib/constants/incidencias"
import {
  formatMes, INCIDENCIA_CATEGORIES, useIncidencias,
  type IncidenciaCategory, type IncidenciaRecord,
} from "@/lib/hooks/useIncidencias"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import { notify } from "@/lib/notify"
import { registerUnsavedChangesGuard } from "@/lib/unsaved-changes"

function currentMonth(): string {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
}

function shiftMonth(month: string, offset: number): string {
  const [year, number] = month.split("-").map(Number)
  const date = new Date(Date.UTC(year, number - 1 + offset, 1))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`
}

function emptyByCategory<T>(value: T): Record<IncidenciaCategory, T> {
  return Object.fromEntries(INCIDENCIA_CATEGORIES.map(category => [category, value])) as Record<IncidenciaCategory, T>
}

/**
 * Captura mensual de incidencias de un empleado en Registros: cantidad
 * por categoría y notas, partiendo de lo guardado en el mes elegido. Con cambios sin guardar,
 * cambiar de mes o salir pide confirmación.
 */
export function useIncidenciasMes(numeroEmpleado: string) {
  const { loading, saving, fetchByEmpleado, saveMonth } = useIncidencias()
  const [selectedMonth, setSelectedMonth] = useState(currentMonth)
  const [records, setRecords] = useState<IncidenciaRecord[]>([])
  const [values, setValues] = useState(() => emptyByCategory(0))
  const [notes, setNotes] = useState(() => emptyByCategory(""))
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    let active = true
    void fetchByEmpleado(numeroEmpleado).then(rows => { if (active) setRecords(rows) })
    return () => { active = false }
  }, [fetchByEmpleado, numeroEmpleado])

  // Al llegar registros o cambiar de mes, la captura parte de lo guardado (durante el render).
  const cargarMes = () => {
    const monthValues = emptyByCategory(0)
    const monthNotes = emptyByCategory("")
    for (const record of records) {
      if (record.mes !== selectedMonth || !INCIDENCIA_CATEGORIES.includes(record.categoria)) continue
      monthValues[record.categoria] = record.valor
      monthNotes[record.categoria] = record.notas ?? ""
    }
    setValues(monthValues)
    setNotes(monthNotes)
    setDirty(false)
  }
  useAlCambiar(records, cargarMes)
  useAlCambiar(selectedMonth, cargarMes)

  const changeValue = (category: IncidenciaCategory, raw: string) => {
    const value = raw === "" ? 0 : Number(raw)
    if (!Number.isInteger(value) || value < 0) return
    setValues(previous => ({ ...previous, [category]: value }))
    setDirty(true)
  }

  const changeNote = (category: IncidenciaCategory, note: string) => {
    setNotes(previous => ({ ...previous, [category]: note }))
    setDirty(true)
  }

  /** `true` si guardó. */
  const save = async () => {
    if (!dirty) return false
    const result = await saveMonth(numeroEmpleado, selectedMonth, values, notes)
    if (!result.success) return false
    setDirty(false)
    setRecords(await fetchByEmpleado(numeroEmpleado))
    return true
  }

  const confirmDiscard = useCallback(() => notify.confirm({
    title: "Descartar cambios",
    description: "Los cambios de este mes no se han guardado.",
    confirmLabel: "Descartar",
    tone: "warning",
    size: "xs",
  }), [])

  // La guardia también cubre el título del header y la barra lateral.
  useEffect(() => {
    if (!dirty) return
    return registerUnsavedChangesGuard(confirmDiscard)
  }, [confirmDiscard, dirty])

  const selectMonth = async (month: string) => {
    if (month === selectedMonth || saving) return
    if (dirty && !(await confirmDiscard())) return
    setSelectedMonth(month)
  }

  return { loading, saving, dirty, selectedMonth, values, notes, changeValue, changeNote, save, selectMonth }
}

export type IncidenciasMes = ReturnType<typeof useIncidenciasMes>

/** Flechas de mes con el nombre del mes en medio. */
export function IncidenciasMesNav({ captura }: { captura: IncidenciasMes }) {
  const { saving, selectedMonth, selectMonth } = captura
  return (
    <nav aria-label="Cambiar mes" className="flex items-center gap-1">
      <Button type="button" variant="ghost" size="icon" className="text-muted-foreground" disabled={saving} onClick={() => void selectMonth(shiftMonth(selectedMonth, -1))} aria-label="Mes anterior">
        <ChevronLeft aria-hidden="true" />
      </Button>
      <span aria-live="polite" className="min-w-32 text-center text-label-sm text-foreground">{formatMes(selectedMonth)}</span>
      <Button type="button" variant="ghost" size="icon" className="text-muted-foreground" disabled={saving} onClick={() => void selectMonth(shiftMonth(selectedMonth, 1))} aria-label="Mes siguiente">
        <ChevronRight aria-hidden="true" />
      </Button>
    </nav>
  )
}

/** Cantidades por categoría y notas del mes. */
export function IncidenciasMesForm({ captura, formId }: { captura: IncidenciasMes; formId: string }) {
  const fieldId = useId()
  const { loading, saving, selectedMonth, values, notes, changeValue, changeNote, save } = captura
  const total = Object.values(values).reduce((sum, value) => sum + value, 0)
  const notedCategories = INCIDENCIA_CATEGORIES.filter(category => values[category] > 0 || notes[category].trim())

  if (loading) {
    return (
      <div className="space-y-2" role="status" aria-label="Cargando incidencias">
        {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-(--control-height) w-full" />)}
      </div>
    )
  }

  return (
    <form id={formId} onSubmit={event => { event.preventDefault(); void save() }} className="space-y-4">
      {/* Rejilla de 12 celdas (11 categorías + total): cabe en 2, 3 o 4 columnas sin huecos. */}
      <fieldset className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-3 lg:grid-cols-4">
        <legend className="sr-only">Incidencias de {formatMes(selectedMonth)}</legend>
        {INCIDENCIA_CATEGORIES.map((category, index) => {
          const id = `${fieldId}-${index}`
          return (
            <div key={category} className="flex min-w-0 items-center justify-between gap-2 bg-card px-3 py-2 sm:gap-3 sm:px-4">
              <Label htmlFor={id} className="min-w-0 truncate text-label-sm text-foreground">{CATEGORY_META[category].shortLabel}</Label>
              <Input id={id} type="number" min={0} step={1} inputMode="numeric" value={values[category] || ""}
                onChange={event => changeValue(category, event.target.value)} placeholder="0" disabled={saving}
                className="w-16 shrink-0 text-center tabular-nums" />
            </div>
          )
        })}
        <div className="flex items-center justify-between gap-2 bg-muted/50 px-3 py-2 sm:gap-3 sm:px-4">
          <span className="text-label-sm text-foreground">Total</span>
          <output aria-live="polite" className="w-16 text-center text-label-sm tabular-nums text-foreground">{total}</output>
        </div>
      </fieldset>

      {/* Notas solo para las categorías con cantidad o con nota previa. */}
      {notedCategories.length > 0 && (
        <fieldset className="grid gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          <legend className="mb-2 text-label-sm text-foreground">Notas</legend>
          {notedCategories.map(category => {
            const id = `${fieldId}-nota-${category}`
            return (
              <div key={category} className="min-w-0 space-y-2">
                <Label htmlFor={id} className="text-body-sm text-muted-foreground">{CATEGORY_META[category].shortLabel}</Label>
                <Input id={id} value={notes[category]} onChange={event => changeNote(category, event.target.value)} placeholder="Nota opcional" disabled={saving} />
              </div>
            )
          })}
        </fieldset>
      )}
      {/* Enter en un campo envía el formulario. */}
      <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
    </form>
  )
}
