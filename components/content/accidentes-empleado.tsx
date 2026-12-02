"use client"

import { useEffect, useState } from "react"
import { CircleAlert } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { isoATexto } from "@/lib/fechas"
import { cargarAccidentesDeEmpleado, SEVERIDADES, type Accidente } from "@/lib/salud-ocupacional"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { cn } from "@/lib/utils"

const HEAD = "whitespace-nowrap text-eyebrow uppercase"

const severidadLabel = (accidente: Accidente) =>
  SEVERIDADES.find(severidad => severidad.value === accidente.severidad)?.label ?? "—"

const incapacidadLabel = (accidente: Accidente) =>
  accidente.incapacidad && accidente.diasIncapacidad
    ? `${accidente.diasIncapacidad} ${accidente.diasIncapacidad === 1 ? "día" : "días"}`
    : "—"

/**
 * Accidentes del empleado en sus Registros, solo lectura: se registran y editan en
 * Occupational Health. Lo ven los roles con canViewEmployeeAccidents (datos médicos).
 */
export function AccidentesEmpleado({ numeroEmpleado }: { numeroEmpleado: string }) {
  const [accidentes, setAccidentes] = useState<Accidente[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    cargarAccidentesDeEmpleado(numeroEmpleado)
      .then(rows => { if (active) setAccidentes(rows) })
      .catch(caught => { if (active) setError(describeSupabaseError(caught, "No se pudieron cargar los accidentes")) })
    return () => { active = false }
  }, [numeroEmpleado])

  return (
    <div className="space-y-4">
      {error ? (
        <Alert variant="destructive">
          <CircleAlert className="size-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : !accidentes ? (
        <div role="status" aria-label="Cargando accidentes" className="space-y-2">
          {Array.from({ length: 3 }, (_, index) => <Skeleton key={index} aria-hidden="true" className="h-(--control-height) w-full" />)}
        </div>
      ) : accidentes.length === 0 ? (
        <p className="rounded-xl border border-dashed px-(--card-padding) py-10 text-center text-body-md text-muted-foreground">
          No hay accidentes registrados para este empleado.
        </p>
      ) : (
        <Card className="overflow-hidden">
          <Table className="table-fixed">
            <caption className="sr-only">Accidentes de #{numeroEmpleado}</caption>
            <TableHeader className="bg-muted/50">
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col" className={cn(HEAD, "w-28")}>Fecha</TableHead>
                <TableHead scope="col" className={HEAD}>Descripción</TableHead>
                <TableHead scope="col" className={cn(HEAD, "hidden w-24 sm:table-cell")}>Severidad</TableHead>
                <TableHead scope="col" className={cn(HEAD, "hidden w-28 text-right sm:table-cell")}>Incapacidad</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {accidentes.map(accidente => (
                <TableRow key={accidente.id}>
                  <TableCell className="text-label-sm tabular-nums text-foreground">
                    <time dateTime={accidente.fecha}>{isoATexto(accidente.fecha)}</time>
                  </TableCell>
                  <TableCell className="text-body-sm text-foreground">
                    <span className="line-clamp-2">{accidente.descripcion}</span>
                    <span className="block text-muted-foreground sm:hidden">
                      {severidadLabel(accidente)} · {incapacidadLabel(accidente)}
                    </span>
                  </TableCell>
                  <TableCell className="hidden text-body-sm text-muted-foreground sm:table-cell">{severidadLabel(accidente)}</TableCell>
                  <TableCell className="hidden text-right text-body-sm tabular-nums text-muted-foreground sm:table-cell">{incapacidadLabel(accidente)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  )
}
