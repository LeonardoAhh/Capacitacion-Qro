"use client"

import { useEffect, useMemo, useState } from "react"
import { SkeletonList } from "@/components/ui/skeleton"
import { CATEGORY_META, categoriaPorCodigo } from "@/lib/constants/incidencias"
import { cargarReporte } from "@/lib/reclutamiento/reporte-diario-datos"
import type { CalendarEvent } from "@/components/ui/month-calendar"
import {
  formatMes, INCIDENCIA_CATEGORIES, useIncidencias,
  type IncidenciaCategory, type IncidenciaRecord,
} from "@/lib/hooks/useIncidencias"

function currentMonth(): string {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
}

/**
 * Incidencias de un empleado por mes, solo para consultar: se cargan al guardar el mes en
 * Reclutamiento › Reporte diario.
 */
export function useIncidenciasMes(numeroEmpleado: string) {
  const { loading, fetchByEmpleado } = useIncidencias()
  const [selectedMonth, setSelectedMonth] = useState(currentMonth)
  const [records, setRecords] = useState<IncidenciaRecord[]>([])

  useEffect(() => {
    let active = true
    void fetchByEmpleado(numeroEmpleado).then(rows => { if (active) setRecords(rows) })
    return () => { active = false }
  }, [fetchByEmpleado, numeroEmpleado])

  const delMes = useMemo(() => {
    const values = Object.fromEntries(INCIDENCIA_CATEGORIES.map(category => [category, 0])) as Record<IncidenciaCategory, number>
    const notes: { category: IncidenciaCategory; nota: string }[] = []
    for (const record of records) {
      if (record.mes !== selectedMonth || !INCIDENCIA_CATEGORIES.includes(record.categoria)) continue
      values[record.categoria] = record.valor
      if (record.notas?.trim()) notes.push({ category: record.categoria, nota: record.notas.trim() })
    }
    return { values, notes }
  }, [records, selectedMonth])

  // Días del mes desde el Reporte diario (la tabla incidencias solo guarda totales).
  // shortcut: baja el reporte de toda la plantilla para leer una fila; pasar a una consulta por empleado si pesa.
  const [dias, setDias] = useState<{ mes: string; codigos: Record<string, string> } | null>(null)
  useEffect(() => {
    let active = true
    cargarReporte(selectedMonth)
      .then(filas => {
        if (!active) return
        const fila = filas?.find(item => item.numero_empleado === numeroEmpleado)
        setDias({ mes: selectedMonth, codigos: fila?.days ?? {} })
      })
      // Sin reporte o sin permiso para leerlo: el calendario queda sin marcas y el resumen sigue.
      .catch(() => { if (active) setDias({ mes: selectedMonth, codigos: {} }) })
    return () => { active = false }
  }, [numeroEmpleado, selectedMonth])

  const eventos = useMemo<CalendarEvent[]>(() => {
    if (dias?.mes !== selectedMonth) return []
    return Object.entries(dias.codigos).flatMap(([dia, codigo]) => {
      const meta = categoriaPorCodigo(codigo)
      return meta ? [{ id: dia, date: `${selectedMonth}-${dia}`, title: meta.shortLabel, tone: meta.color }] : []
    })
  }, [dias, selectedMonth])

  return { loading, selectedMonth, selectMonth: setSelectedMonth, eventos, ...delMes }
}

export type IncidenciasMes = ReturnType<typeof useIncidenciasMes>

/** Cantidad por categoría y total del mes, y las notas que tenga. */
export function IncidenciasMesResumen({ captura }: { captura: IncidenciasMes }) {
  const { loading, selectedMonth, values, notes } = captura
  const total = Object.values(values).reduce((sum, value) => sum + value, 0)

  if (loading) return <SkeletonList label="Cargando incidencias" />

  return (
    <div className="space-y-4">
      {/* Rejilla de 12 celdas (11 categorías + total): 2 o 3 columnas, y una sola junto al calendario. */}
      <dl aria-label={`Incidencias de ${formatMes(selectedMonth)}`} className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-3 lg:grid-cols-1">
        {INCIDENCIA_CATEGORIES.map(category => (
          <div key={category} className="flex min-h-(--control-height) min-w-0 items-center justify-between gap-2 bg-(--card-surface) px-3 py-2 sm:gap-3 sm:px-4">
            <dt className="min-w-0 truncate text-label-sm text-foreground">{CATEGORY_META[category].shortLabel}</dt>
            <dd className={values[category] ? "text-foreground" : "text-muted-foreground"}>{values[category]}</dd>
          </div>
        ))}
        <div className="flex min-h-(--control-height) items-center justify-between gap-2 bg-muted/50 px-3 py-2 sm:gap-3 sm:px-4">
          <dt className="text-label-sm text-foreground">Total</dt>
          <dd className="text-label-sm text-foreground">{total}</dd>
        </div>
      </dl>

      {notes.length > 0 && (
        <section aria-label="Notas" className="space-y-2">
          <h3 className="text-label-sm text-foreground">Notas</h3>
          <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-1">
            {notes.map(({ category, nota }) => (
              <div key={category} className="min-w-0">
                <dt className="text-body-sm text-muted-foreground">{CATEGORY_META[category].shortLabel}</dt>
                <dd className="text-body-md text-foreground">{nota}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  )
}
