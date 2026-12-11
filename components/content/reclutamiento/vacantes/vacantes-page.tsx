"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { SkeletonList } from "@/components/ui/skeleton"
import { SummaryStrip } from "@/components/ui/summary-strip"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TabsBar, TabsToolbarProvider } from "@/components/ui/tabs-toolbar"
import { leerPlantillaOcupada, type PlantillaOcupada } from "@/lib/catalogos/plantilla-autorizada"
import { calcularVacantes, type Vacante } from "@/lib/reclutamiento/vacantes"
import { cargarAsignaciones, type VacanteAsignada } from "@/lib/reclutamiento/asignar-vacante"
import { PARAM_TARJETA, RUTA_TABLERO, type KanbanMiembro } from "@/lib/kanban"
import { AsignarVacanteDialog } from "./asignar-vacante-dialog"
import { fetchAllRows } from "@/lib/supabase/fetchAll"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { recordado, recordar } from "@/lib/reclutamiento/memoria"

/** Cantidad en su color o un guion si no falta nadie. */
function Faltan({ n, tono }: { n: number; tono: string }) {
  return n > 0 ? <span className={tono}>{n}</span> : <span className="text-muted-foreground">-</span>
}

/**
 * Vacantes (Reclutamiento): puestos donde faltan personas contra la plantilla autorizada de
 * Catálogos. Los empleados cubren primero la plantilla y lo que sobra, el respaldo. Cada puesto se
 * asigna a una persona: crea su tarjeta Vacante en Reclutamiento › Kanban.
 */
export function VacantesPage() {
  const [filas, setFilas] = useState<PlantillaOcupada[] | null>(() => recordado("vacantes"))
  const [error, setError] = useState<string | null>(null)
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null)
  const [asignacion, setAsignacion] = useState<{ asignadas: VacanteAsignada[]; miembros: KanbanMiembro[] } | null>(() => recordado("vacantes:asignacion"))
  const [asignando, setAsignando] = useState<Vacante | null>(null)

  const cargar = useCallback(async () => {
    try {
      const [plantilla, asignaciones] = await Promise.all([
        leerPlantillaOcupada((tabla, columnas) => fetchAllRows(tabla, columnas)),
        // Sin el tablero, las vacantes se ven igual, solo sin asignar.
        cargarAsignaciones().catch(err => { console.error("No se pudieron leer las asignaciones:", err); return null }),
      ])
      setFilas(recordar("vacantes", plantilla))
      setAsignacion(recordar("vacantes:asignacion", asignaciones))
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
  const asignadaDe = new Map((asignacion?.asignadas ?? []).map(a => [a.plantilla_id, a]))
  const nombreDe = new Map((asignacion?.miembros ?? []).map(m => [m.user_id, m.nombre]))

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
        <EmptyState ilustracion="credencial" title="Sin vacantes" description="Todos los puestos de la plantilla autorizada están cubiertos." />
      ) : (
        <div className="space-y-4">
          <SummaryStrip items={[
            { label: "Vacantes", value: plantilla + respaldo, detail: `En ${vacantes.length} ${vacantes.length === 1 ? "puesto" : "puestos"}` },
            { label: "De plantilla", value: plantilla, detail: "Faltan en plantilla", tone: plantilla ? "text-destructive" : undefined },
            { label: "De respaldo", value: respaldo, detail: "Faltan en respaldo", tone: respaldo ? "text-warning-deep" : undefined },
          ]} />

          <Card className="min-w-0 overflow-hidden">
            <Table className="table-fixed">
              <caption className="sr-only">Vacantes por puesto y área</caption>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Puesto</TableHead>
                  <TableHead scope="col" className="hidden lg:table-cell">Área</TableHead>
                  <TableHead scope="col" className="hidden w-28 text-right sm:table-cell">Ocupados</TableHead>
                  <TableHead scope="col" className="hidden w-24 text-right sm:table-cell">Plantilla</TableHead>
                  <TableHead scope="col" className="hidden w-24 text-right sm:table-cell">Respaldo</TableHead>
                  {asignacion && <TableHead scope="col" className="w-28 sm:w-40">Asignada a</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {vacantes.map(v => {
                  const ubicacion = `${nombrePropio(v.departamento)} › ${nombrePropio(v.area.name)}`
                  return (
                    <TableRow key={v.id} marca={JSON.stringify(v)}>
                      <TableCell>
                        <span className="block truncate text-label-sm text-foreground">{nombrePropio(v.puesto)}</span>
                        <span className="block truncate text-body-sm text-muted-foreground lg:hidden">{ubicacion}</span>
                        {/* En celular no caben las columnas Plantilla y Respaldo: lo que falta va aquí. */}
                        <span className="block truncate text-body-sm text-muted-foreground sm:hidden">
                          {v.faltanPlantilla > 0 && <>Plantilla <span className="text-destructive">{v.faltanPlantilla}</span></>}
                          {v.faltanPlantilla > 0 && v.faltanRespaldo > 0 && " · "}
                          {v.faltanRespaldo > 0 && <>Respaldo <span className="text-warning-deep">{v.faltanRespaldo}</span></>}
                        </span>
                      </TableCell>
                      <TableCell className="hidden truncate text-body-sm text-muted-foreground lg:table-cell">{ubicacion}</TableCell>
                      <TableCell className="hidden text-right sm:table-cell">{v.ocupados} de {v.autorizados + v.respaldo}</TableCell>
                      <TableCell className="hidden text-right sm:table-cell"><Faltan n={v.faltanPlantilla} tono="text-destructive" /></TableCell>
                      <TableCell className="hidden text-right sm:table-cell"><Faltan n={v.faltanRespaldo} tono="text-warning-deep" /></TableCell>
                      {asignacion && (
                        <TableCell className="py-1">
                          {(() => {
                            const tarjeta = asignadaDe.get(v.id)
                            return tarjeta ? (
                              <Link href={`${RUTA_TABLERO.reclutamiento}?${PARAM_TARJETA}=${tarjeta.id}`}
                                className="block truncate rounded-md text-body-sm text-primary-text underline-offset-4 hover:underline">
                                {(tarjeta.responsable_id && nombreDe.get(tarjeta.responsable_id)) || "Sin responsable"}
                              </Link>
                            ) : (
                              <Button type="button" variant="outline" size="sm" onClick={() => setAsignando(v)}
                                aria-label={`Asignar ${nombrePropio(v.puesto)} de ${nombrePropio(v.area.name)}`}>
                                Asignar
                              </Button>
                            )
                          })()}
                        </TableCell>
                      )}
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </Card>
        </div>
      )}
      {asignacion && (
        <AsignarVacanteDialog vacante={asignando} miembros={asignacion.miembros} onClose={() => setAsignando(null)} onAsignada={cargar} />
      )}
    </TabsToolbarProvider>
  )
}
