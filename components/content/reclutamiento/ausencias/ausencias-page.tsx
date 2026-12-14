"use client"

import { useCallback, useEffect, useState } from "react"
import { CalendarPlus, EllipsisVertical } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { SkeletonList } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TablePagination } from "@/components/ui/table-pagination"
import { TabsBar, TabsToolbar, TabsToolbarProvider } from "@/components/ui/tabs-toolbar"
import { formatFechaCorta } from "@/lib/fechas"
import { useRole, useUser } from "@/lib/hooks"
import { useFilasQueCaben } from "@/lib/hooks/useFilasQueCaben"
import { notify } from "@/lib/notify"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { eliminarAusencia, listarAusencias, marcarAusenciasVistas, revisarAusencia } from "@/lib/reclutamiento/ausencias-datos"
import { ESTADO_AUSENCIA, etiquetaTipo, type Ausencia } from "@/lib/reclutamiento/ausencias"
import { SolicitarAusenciaDialog } from "./solicitar-ausencia-dialog"
import { recordado, recordar, useRecordado } from "@/lib/reclutamiento/memoria"

const PAGE_SIZE = 10

/**
 * Ausencias: cada quien solicita vacaciones o permisos y ve las suyas; dev ve todas y las autoriza o
 * rechaza. Las pendientes se eliminan: las propias, o cualquiera siendo dev.
 */
export function AusenciasPage() {
  const { user } = useUser()
  const { role } = useRole()
  const esDev = role === "dev"
  const [tablaRef, pageSize] = useFilasQueCaben(PAGE_SIZE)
  const [page, setPage] = useRecordado("ausencias.page", 1)
  const [datos, setDatos] = useState<{ filas: Ausencia[]; total: number } | null>(() => recordado(`ausencias:${page}`))
  const [error, setError] = useState<string | null>(null)
  const [solicitando, setSolicitando] = useState(false)
  const [ocupada, setOcupada] = useState<string | null>(null)
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null)

  const cargar = useCallback(async () => {
    try {
      setDatos(recordar(`ausencias:${page}`, await listarAusencias(page, pageSize)))
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar las solicitudes")
    }
  }, [page, pageSize])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar solo cambia el estado después de un await; el análisis no lo distingue.
  useEffect(() => { void cargar() }, [cargar])
  // Entrar aquí da por vistos los resultados de las propias solicitudes.
  useEffect(() => { if (user?.id) marcarAusenciasVistas(user.id) }, [user?.id])

  async function accion(ausencia: Ausencia, hacer: () => Promise<void>, exito: string) {
    setOcupada(ausencia.id)
    try {
      await hacer()
      notify.success(exito)
      await cargar()
    } catch (err) {
      // El motivo (mensaje de la base) puede ser largo: va en la descripción.
      notify.error("No se pudo completar la acción", { description: err instanceof Error ? err.message : undefined })
    } finally {
      setOcupada(null)
    }
  }

  async function eliminar(ausencia: Ausencia) {
    const ok = await notify.confirm({
      title: "¿Eliminar solicitud?",
      description: `Se eliminará la solicitud «${etiquetaTipo(ausencia.tipo)}» de ${nombrePropio(ausencia.solicitante_nombre)}. No se puede deshacer.`,
      confirmLabel: "Eliminar", size: "xs", tone: "destructive",
    })
    if (ok) await accion(ausencia, () => eliminarAusencia(ausencia.id), "Solicitud eliminada")
  }

  if (error) return <ErrorState fullScreen={false} title="No se pudieron cargar las solicitudes" description={error} primaryAction={{ label: "Reintentar", onClick: () => void cargar() }} />

  const filas = datos?.filas ?? []

  return (
    <TabsToolbarProvider value={toolbar}>
      {/* Barra del sistema: qué se ve a la izquierda, la acción a la derecha. */}
      <TabsBar slotRef={setToolbar}>
        <p className="text-body-sm text-muted-foreground">{esDev ? "Solicitudes de todo el equipo" : "Tus solicitudes de vacaciones y permisos"}</p>
      </TabsBar>
      <TabsToolbar>
        <Button size="sm" className="touch-target" onClick={() => setSolicitando(true)} aria-label="Solicitar ausencia">
          <CalendarPlus aria-hidden="true" /><span className="hidden @3xl:inline">Solicitar ausencia</span>
        </Button>
      </TabsToolbar>
      <div className="space-y-4">

      {!datos ? (
        <SkeletonList label="Cargando solicitudes" />
      ) : filas.length === 0 && datos.total === 0 ? (
        <EmptyState ilustracion="calendario" title="Aún no hay solicitudes" description="Cuando alguien solicite una ausencia, aparecerá aquí." />
      ) : (
        <Card ref={tablaRef} className="min-w-0 overflow-hidden">
          <Table className="table-fixed">
            <caption className="sr-only">Solicitudes de ausencia</caption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Solicitante</TableHead>
                <TableHead scope="col" className="hidden w-28 sm:table-cell">Tipo</TableHead>
                <TableHead scope="col" className="w-48">Fechas</TableHead>
                <TableHead scope="col" className="hidden w-32 lg:table-cell">Solicitada</TableHead>
                <TableHead scope="col" className="hidden w-36 md:table-cell">Estado</TableHead>
                <TableHead scope="col" className="w-14 px-1"><span className="sr-only">Acciones</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filas.map(ausencia => {
                const pendiente = ausencia.estado === "pendiente"
                const puedeEliminar = pendiente && (esDev || ausencia.solicitante_id === user?.id)
                const estado = ESTADO_AUSENCIA[ausencia.estado]
                return (
                  <TableRow key={ausencia.id} marca={JSON.stringify(ausencia)}>
                    <TableCell>
                      <span className="block truncate text-label-sm text-foreground">{nombrePropio(ausencia.solicitante_nombre)}</span>
                      <span className="block truncate text-body-sm text-muted-foreground sm:hidden">{etiquetaTipo(ausencia.tipo)}</span>
                      {ausencia.requiere_excepcion && <span className="block truncate text-body-sm text-warning-deep">Excepción de anticipación</span>}
                    </TableCell>
                    <TableCell className="hidden text-body-sm sm:table-cell">{etiquetaTipo(ausencia.tipo)}</TableCell>
                    <TableCell className="text-body-sm">
                      {formatFechaCorta(ausencia.inicio)}{ausencia.fin !== ausencia.inicio && ` – ${formatFechaCorta(ausencia.fin)}`}
                      <span className="block md:hidden"><Badge variant={estado.tono} size="sm">{estado.label}</Badge></span>
                    </TableCell>
                    <TableCell className="hidden text-body-sm text-muted-foreground lg:table-cell">{formatFechaCorta(ausencia.solicitada_en.slice(0, 10))}</TableCell>
                    <TableCell className="hidden md:table-cell"><Badge variant={estado.tono} size="sm">{estado.label}</Badge></TableCell>
                    <TableCell className="px-1 py-0 text-center">
                      {(puedeEliminar || (esDev && pendiente)) && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="text-muted-foreground" disabled={ocupada === ausencia.id}
                              aria-label={`Acciones de la solicitud de ${nombrePropio(ausencia.solicitante_nombre)}`}>
                              <EllipsisVertical aria-hidden="true" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {esDev && pendiente && <>
                              <DropdownMenuItem onSelect={() => void accion(ausencia, () => revisarAusencia(ausencia.id, "autorizada"), "Solicitud autorizada")}>
                                Autorizar
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => void accion(ausencia, () => revisarAusencia(ausencia.id, "rechazada"), "Solicitud rechazada")}>
                                Rechazar
                              </DropdownMenuItem>
                            </>}
                            {puedeEliminar && (
                              <DropdownMenuItem destructive onSelect={() => void eliminar(ausencia)}>
                                Eliminar
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          <TablePagination page={page} pageSize={pageSize} total={datos.total} onPageChange={setPage} label="Paginación de solicitudes" />
        </Card>
      )}

      <SolicitarAusenciaDialog open={solicitando} onClose={() => setSolicitando(false)} onEnviada={cargar} />
      </div>
    </TabsToolbarProvider>
  )
}
