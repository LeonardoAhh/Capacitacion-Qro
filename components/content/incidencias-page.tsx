"use client"

import { IncidenciasMesNav, IncidenciasMesResumen, useIncidenciasMes } from "@/components/content/incidencias-mes"

/** Incidencias de un empleado por mes, solo para consultar: llegan del Reporte diario de Reclutamiento. */
export function IncidenciasPage({ numeroEmpleado }: { numeroEmpleado: string }) {
  const captura = useIncidenciasMes(numeroEmpleado)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <IncidenciasMesNav captura={captura} />
        <p className="text-body-sm text-muted-foreground">Se cargan al guardar el mes en Reclutamiento › Reporte diario.</p>
      </div>
      <IncidenciasMesResumen captura={captura} />
    </div>
  )
}
