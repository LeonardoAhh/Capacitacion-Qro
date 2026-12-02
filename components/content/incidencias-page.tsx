"use client"

import { Spinner } from "@/components/ui/spinner"
import { useId } from "react"
import { Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import { IncidenciasMesForm, IncidenciasMesNav, useIncidenciasMes } from "@/components/content/incidencias-mes"

/** Captura mensual de incidencias de un empleado: cantidad por categoría y notas opcionales. */
export function IncidenciasPage({ numeroEmpleado }: { numeroEmpleado: string }) {
  const formId = `${useId()}-form`
  const captura = useIncidenciasMes(numeroEmpleado)
  const { loading, saving, dirty } = captura

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <IncidenciasMesNav captura={captura} />
        <Button type="submit" form={formId} size="sm" className="touch-target ml-auto" disabled={!dirty || saving || loading} aria-busy={saving || undefined}>
          {saving ? <Spinner /> : <Check aria-hidden="true" />}
          Guardar cambios
        </Button>
      </div>
      <IncidenciasMesForm captura={captura} formId={formId} />
    </div>
  )
}
