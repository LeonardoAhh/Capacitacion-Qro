"use client"

import { useCallback, useEffect, useState } from "react"
import { CalendarPlus } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { RemovedTableRow } from "@/components/ui/removed-item"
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
import { AusenciaPanel } from "./ausencia-panel"
import { SIDE_PANEL_QUERY } from "@/components/ui/side-panel"
import { useMediaQuery } from "@/lib/hooks/useMediaQuery"
import { recordado, recordar, useRecordado } from "@/lib/reclutamiento/memoria"

const PAGE_SIZE = 10

/**
 * Ausencias: cada quien solicita vacaciones o permisos y ve las suyas; dev ve todas y las autoriza o
 * rechaza. Las pendientes se eliminan: las propias, o cualquiera siendo dev. Todo desde la ficha de la
 * solicitud (AusenciaPanel), que se abre al hacer clic en la fila.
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
  // La ficha y "Solicitar ausencia" comparten el lugar junto a la tabla: abrir una cierra la otra.
  const [abiertaId, setAbiertaId] = useState<string | null>(null)
  const abrir = (id: string) => { setSolicitando(false); setAbiertaId(id) }
  const lateral = useMediaQuery(SIDE_PANEL_QUERY)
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

  // Borrado: la ficha se cierra y la fila muestra "Solicitud eliminada" y cae (RemovedTableRow); al
  // terminar se recarga la tabla, que ya no la trae.
  const [removingId, setRemovingId] = useState<string | null>(null)

  /** `recargar` false: quien llama recarga después (el borrado, al terminar de caer la fila). */
  async function accion(ausencia: Ausencia, hacer: () => Promise<void>, exito: string, recargar = true): Promise<boolean> {
    setOcupada(ausencia.id)
    try {
      await hacer()
      notify.success(exito)
      if (recargar) await cargar()
      return true
    } catch (err) {
      // El motivo (mensaje de la base) puede ser largo: va en la descripción.
      notify.error("No se pudo completar la acción", { description: err instanceof Error ? err.message : undefined })
      return false
    } finally {
      setOcupada(null)
    }
  }


  if (error) return <ErrorState fullScreen={false} title="No se pudieron cargar las solicitudes" description={error} primaryAction={{ label: "Reintentar", onClick: () => void cargar() }} />

  const filas = datos?.filas ?? []
  const abierta = filas.find(ausencia => ausencia.id === abiertaId) ?? null
  // Con la ficha o la solicitud al lado (solo desde lg), la tabla queda con Solicitante, Fechas y Estado.
  const conFicha = lateral && (abierta !== null || solicitando)

  return (
    <TabsToolbarProvider value={toolbar}>
      {/* Barra del sistema: qué se ve a la izquierda, la acción a la derecha. */}
      <TabsBar slotRef={setToolbar}>
        <p className="text-body-sm text-muted-foreground">{esDev ? "Solicitudes de todo el equipo" : "Tus solicitudes de vacaciones y permisos"}</p>
      </TabsBar>
      <TabsToolbar>
        <Button size="sm" onClick={() => { setAbiertaId(null); setSolicitando(true) }} aria-label="Solicitar ausencia">
          <CalendarPlus aria-hidden="true" /><span className="hidden @3xl:inline">Solicitar ausencia</span>
        </Button>
      </TabsToolbar>
      {/* La ficha abierta va a la derecha de la tabla, dentro de la página. */}
      <div className="flex items-start">
      <div className="min-w-0 flex-1 space-y-4">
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
                {!conFicha && <TableHead scope="col" className="hidden w-28 sm:table-cell">Tipo</TableHead>}
                <TableHead scope="col" className="w-48">Fechas</TableHead>
                {!conFicha && <TableHead scope="col" className="hidden w-32 lg:table-cell">Solicitada</TableHead>}
                <TableHead scope="col" className="hidden w-36 md:table-cell">Estado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filas.map(ausencia => {
                if (ausencia.id === removingId) {
                  return <RemovedTableRow key={ausencia.id} colSpan={conFicha ? 3 : 5} label="Solicitud eliminada"
                    onDone={() => { setRemovingId(null); void cargar() }} />
                }
                const estado = ESTADO_AUSENCIA[ausencia.estado]
                return (
                  <TableRow key={ausencia.id} marca={JSON.stringify(ausencia)} data-state={ausencia.id === abiertaId ? "selected" : undefined}
                    className="cursor-pointer" onClick={() => abrir(ausencia.id)}>
                    <TableCell>
                      <button type="button" onClick={event => { event.stopPropagation(); abrir(ausencia.id) }}
                        className="block w-full truncate rounded-md text-left text-label-sm text-foreground">{nombrePropio(ausencia.solicitante_nombre)}</button>
                      <span className="block truncate text-body-sm text-muted-foreground sm:hidden">{etiquetaTipo(ausencia.tipo)}</span>
                      {ausencia.requiere_excepcion && <span className="block truncate text-body-sm text-warning-deep">Excepción de anticipación</span>}
                    </TableCell>
                    {!conFicha && <TableCell className="hidden text-body-sm sm:table-cell">{etiquetaTipo(ausencia.tipo)}</TableCell>}
                    <TableCell className="text-body-sm">
                      {formatFechaCorta(ausencia.inicio)}{ausencia.fin !== ausencia.inicio && ` – ${formatFechaCorta(ausencia.fin)}`}
                      <span className="block md:hidden"><Badge variant={estado.tono} size="sm">{estado.label}</Badge></span>
                    </TableCell>
                    {!conFicha && <TableCell className="hidden text-body-sm text-muted-foreground lg:table-cell">{formatFechaCorta(ausencia.solicitada_en.slice(0, 10))}</TableCell>}
                    <TableCell className="hidden md:table-cell"><Badge variant={estado.tono} size="sm">{estado.label}</Badge></TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          <TablePagination page={page} pageSize={pageSize} total={datos.total} onPageChange={setPage} label="Paginación de solicitudes" />
        </Card>
      )}

      </div>
      <SolicitarAusenciaDialog open={solicitando} onClose={() => setSolicitando(false)}
        onEnviada={async id => {
          // La nueva queda primera (más reciente): se abre su ficha en la página 1.
          setAbiertaId(id)
          if (page === 1) await cargar()
          else setPage(1)
        }} />
      <AusenciaPanel ausencia={abierta} open={abierta !== null} esDev={esDev} userId={user?.id ?? null}
        ocupada={ocupada !== null && ocupada === abierta?.id} onClose={() => setAbiertaId(null)}
        onRevisar={(ausencia, estado) => void accion(ausencia, () => revisarAusencia(ausencia.id, estado), estado === "autorizada" ? "Solicitud autorizada" : "Solicitud rechazada")}
        onEliminar={async ausencia => {
          const borrada = await accion(ausencia, () => eliminarAusencia(ausencia.id), "Solicitud eliminada", false)
          if (borrada) setRemovingId(ausencia.id)
          return borrada
        }} />
      </div>
    </TabsToolbarProvider>
  )
}
