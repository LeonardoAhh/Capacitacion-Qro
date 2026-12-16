"use client"

import { useState } from "react"
import { IncidenciasMesResumen, useIncidenciasMes } from "@/components/content/incidencias-mes"
import { MonthCalendar } from "@/components/ui/month-calendar"
import { formatMes } from "@/lib/hooks/useIncidencias"

/**
 * Incidencias de un empleado por mes, solo para consultar: llegan del Reporte diario de Reclutamiento.
 * El calendario dice qué día fue cada una; el resumen, cuántas hay de cada tipo.
 */
export function IncidenciasPage({ numeroEmpleado }: { numeroEmpleado: string }) {
  const captura = useIncidenciasMes(numeroEmpleado)
  const [elegido, setElegido] = useState("")

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <MonthCalendar
        month={`${captura.selectedMonth}-01`}
        onMonthChange={fecha => { setElegido(""); captura.selectMonth(fecha.slice(0, 7)) }}
        selected={elegido}
        onSelect={setElegido}
        events={captura.eventos}
        countLabel={["incidencia", "incidencias"]}
        label={`Incidencias de ${formatMes(captura.selectedMonth)}`}
      />
      {/* Empieza a la altura de la cuadrícula, no de la fila del mes (botones sm + gap-3 del calendario). */}
      <div className="lg:mt-[calc(var(--control-height-sm)+--spacing(3))]">
        <IncidenciasMesResumen captura={captura} />
      </div>
    </div>
  )
}
