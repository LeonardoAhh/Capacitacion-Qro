"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Card } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { SkeletonList } from "@/components/ui/skeleton"
import { SummaryStrip } from "@/components/ui/summary-strip"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TabsBar, TabsToolbarProvider } from "@/components/ui/tabs-toolbar"
import { leerPlantillaOcupada, type PlantillaOcupada } from "@/lib/catalogos/plantilla-autorizada"
import { calcularVacantes } from "@/lib/reclutamiento/vacantes"
import { fetchAllRows } from "@/lib/supabase/fetchAll"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { nombrePropio } from "@/lib/texto/nombre-propio"

/** Cantidad en su color o un guion si no falta nadie. */
function Faltan({ n, tono }: { n: number; tono: string }) {
  return n > 0 ? <span className={tono}>{n}</span> : <span className="text-muted-foreground">-</span>
}

/**
 * Vacantes (Reclutamiento): puestos donde faltan personas contra la plantilla autorizada de
 * Catálogos. Los empleados cubren primero la plantilla y lo que sobra, el respaldo.
 */
export function VacantesPage() {
  const [filas, setFilas] = useState<PlantillaOcupada[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null)

  const cargar = useCallback(async () => {
    try {
      setFilas(await leerPlantillaOcupada((tabla, columnas) => fetchAllRows(tabla, columnas)))
      setError(null)
    } catch (err) {
      setError(describeSupabaseError(err, "No se pudieron cargar las vacantes"))
    }
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar solo cambia el estado después de un await; el análisis no lo distingue.
  useEffect(() => { void cargar() }, [cargar])

  const vacantes = useMemo(() => filas && calcularVacantes(filas), [filas])
  const plantilla = vacantes?.reduce((suma, v) => suma + v.faltanPlantilla, 0) ?? 0
  const respaldo = vacantes?.reduce((suma, v) => suma + v.faltanRespaldo, 0) ?? 0

  return (
    <TabsToolbarProvider value={toolbar}>
      <TabsBar slotRef={setToolbar}>
        <p className="text-body-sm text-muted-foreground">Puestos con falta de personal contra la plantilla autorizada</p>
      </TabsBar>
      {error ? (
        <ErrorState fullScreen={false} title="No se pudieron cargar las vacantes" description={error} primaryAction={{ label: "Reintentar", onClick: () => void cargar() }} />
      ) : !vacantes ? (
        <SkeletonList label="Cargando vacantes" />
      ) : vacantes.length === 0 ? (
        <EmptyState title="Sin vacantes" description="Todos los puestos de la plantilla autorizada están cubiertos." />
      ) : (
        <div className="space-y-4">
          <SummaryStrip items={[
            { label: "Vacantes", value: plantilla + respaldo, detail: `En ${vacantes.length} ${vacantes.length === 1 ? "puesto" : "puestos"}` },
            { label: "De plantilla", value: plantilla, detail: "Faltan para la plantilla autorizada", tone: plantilla ? "text-destructive" : undefined },
            { label: "De respaldo", value: respaldo, detail: "Faltan para el respaldo", tone: respaldo ? "text-warning-deep" : undefined },
          ]} />

          <Card className="min-w-0 overflow-hidden">
            <Table className="table-fixed">
              <caption className="sr-only">Vacantes por puesto y área</caption>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead scope="col">Puesto</TableHead>
                  <TableHead scope="col" className="hidden lg:table-cell">Área</TableHead>
                  <TableHead scope="col" className="hidden w-28 text-right sm:table-cell">Ocupados</TableHead>
                  <TableHead scope="col" className="w-24 text-right">Plantilla</TableHead>
                  <TableHead scope="col" className="w-24 text-right">Respaldo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vacantes.map(v => {
                  const ubicacion = `${nombrePropio(v.departamento)} › ${nombrePropio(v.area.name)}`
                  return (
                    <TableRow key={v.id}>
                      <TableCell>
                        <span className="block truncate text-label-sm text-foreground">{nombrePropio(v.puesto)}</span>
                        <span className="block truncate text-body-sm text-muted-foreground lg:hidden">{ubicacion}</span>
                      </TableCell>
                      <TableCell className="hidden truncate text-body-sm text-muted-foreground lg:table-cell">{ubicacion}</TableCell>
                      <TableCell className="hidden text-right tabular-nums sm:table-cell">{v.ocupados} de {v.autorizados + v.respaldo}</TableCell>
                      <TableCell className="text-right tabular-nums"><Faltan n={v.faltanPlantilla} tono="text-destructive" /></TableCell>
                      <TableCell className="text-right tabular-nums"><Faltan n={v.faltanRespaldo} tono="text-warning-deep" /></TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </Card>
        </div>
      )}
    </TabsToolbarProvider>
  )
}
