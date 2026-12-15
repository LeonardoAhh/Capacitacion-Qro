"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { UserPlus } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { HeaderSearch } from "@/components/ui/header-search"
import { SkeletonList } from "@/components/ui/skeleton"
import { EmployeeCell } from "@/components/ui/employee-cell"
import { RemovedTableRow } from "@/components/ui/removed-item"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TablePagination } from "@/components/ui/table-pagination"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { TabsBar, TabsToolbar, TabsToolbarProvider } from "@/components/ui/tabs-toolbar"
import { formatFechaCorta } from "@/lib/fechas"
import { useRole } from "@/lib/hooks"
import { useFilasQueCaben } from "@/lib/hooks/useFilasQueCaben"
import { DESKTOP_QUERY, useMediaQuery } from "@/lib/hooks/useMediaQuery"
import { SIDE_PANEL_QUERY } from "@/components/ui/side-panel"
import { notify } from "@/lib/notify"
import { borrarCandidato, cargarCandidatos, contratarCandidato, guardarCandidato } from "@/lib/reclutamiento/candidatos-datos"
import { buscarCandidatos, enGrupo, etapaDe, type Candidato, type DatosCandidato, type Grupo } from "@/lib/reclutamiento/candidatos"
import { useReclutadores } from "@/lib/reclutamiento/reclutadores"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { CandidatoPanel } from "./candidato-panel"
import { NuevoCandidatoDialog } from "./nuevo-candidato-dialog"
import { recordado, recordar, useRecordado } from "@/lib/reclutamiento/memoria"
import { useContextoAsistente } from "@/lib/asistente/contexto-pantalla"

const GRUPOS: { value: Grupo; label: string }[] = [
  { value: "activos", label: "En proceso" },
  { value: "contratados", label: "Contratados" },
  { value: "todos", label: "Todos" },
]
const PAGE_SIZE = 10

/**
 * Candidatos (Reclutamiento): quién está en proceso, en qué etapa y con qué cita, como /candidates
 * de rys. La ficha se edita en su lugar; Contratar lo vincula con su empleado. El resumen para
 * WhatsApp lo da el asistente.
 */
export function CandidatosPage() {
  const { role } = useRole()
  const reclutadores = useReclutadores()
  const [candidatos, setCandidatos] = useState<Candidato[] | null>(() => recordado("candidatos"))
  const [error, setError] = useState<string | null>(null)
  const [grupoGuardado, setGrupo] = useRecordado<Grupo>("candidatos.grupo", "activos")
  // En el teléfono solo existe "En proceso": la pestaña recordada en escritorio no aplica aquí.
  const esEscritorio = useMediaQuery(DESKTOP_QUERY)
  const grupo: Grupo = esEscritorio ? grupoGuardado : "activos"
  const [busqueda, setBusqueda] = useRecordado("candidatos.busqueda", "")
  const [page, setPage] = useRecordado("candidatos.page", 1)
  const [abiertoId, setAbiertoId] = useState<string | null>(null)
  // La ficha y el alta comparten el lugar junto a la tabla: abrir una cierra la otra.
  const [agregando, setAgregando] = useState(false)
  // La última fila abierta queda marcada al cerrar el expediente o al volver a la pantalla.
  const [ultimoId, setUltimoId] = useRecordado<string | null>("candidatos.ultimo", null)
  const abrir = (id: string) => { setAgregando(false); setAbiertoId(id); setUltimoId(id) }
  const cerrar = () => setAbiertoId(null)
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null)
  // Borrado: la ficha se cierra y su fila muestra "Candidato eliminado" y cae (RemovedTableRow);
  // al terminar, el candidato sale de la lista.
  const [removingId, setRemovingId] = useState<string | null>(null)
  const quitar = (id: string) => {
    setCandidatos(actual => actual && actual.filter(c => c.id !== id))
    setRemovingId(actual => actual === id ? null : actual)
  }

  const cargar = useCallback(async () => {
    try {
      setCandidatos(recordar("candidatos", await cargarCandidatos()))
      setError(null)
    } catch (err) {
      setError(describeSupabaseError(err, "No se pudieron cargar los candidatos"))
    }
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar solo cambia el estado después de un await; el análisis no lo distingue.
  useEffect(() => { void cargar() }, [cargar])

  const nombreReclutador = useCallback((id: string | null) => {
    const r = id ? reclutadores?.find(r => r.id === id) : null
    return r ? nombrePropio(r.nombre_corto) : "Sin asignar"
  }, [reclutadores])

  const lista = useMemo(() => candidatos ?? [], [candidatos])
  const filtrados = buscarCandidatos(lista.filter(c => enGrupo(c, grupo)), busqueda)
  const [tablaRef, pageSize] = useFilasQueCaben(PAGE_SIZE)
  const totalPages = Math.max(1, Math.ceil(filtrados.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const visibles = filtrados.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const abierto = lista.find(c => c.id === abiertoId) ?? null
  // Con la ficha o el alta al lado (solo desde lg), la tabla se angosta a Candidato, Entrevista y Etapa.
  const conFicha = useMediaQuery(SIDE_PANEL_QUERY) && (abierto !== null || agregando)
  useContextoAsistente("candidatos", {
    "Pestaña de Candidatos": GRUPOS.find(g => g.value === grupo)?.label,
    "Búsqueda": busqueda,
    "Candidato abierto": abierto ? `${nombrePropio(abierto.nombre)}, ${nombrePropio(abierto.puesto)} (${etapaDe(abierto.etapa).label})` : null,
  })

  const reemplazar = (candidato: Candidato) =>
    setCandidatos(actual => actual && (actual.some(c => c.id === candidato.id) ? actual.map(c => c.id === candidato.id ? candidato : c) : [candidato, ...actual]))

  async function guardar(candidato: Candidato, datos: DatosCandidato) {
    try {
      reemplazar(await guardarCandidato(candidato.id, datos))
      return true
    } catch (err) {
      notify.error(describeSupabaseError(err, "No se pudo guardar el candidato"))
      return false
    }
  }

  async function contratar(candidato: Candidato, numero: string) {
    try {
      reemplazar(await contratarCandidato(candidato.id, numero))
      notify.success("Candidato contratado")
      cerrar()
      return true
    } catch (err) {
      notify.error(describeSupabaseError(err, "No se pudo contratar al candidato"))
      return false
    }
  }

  async function borrar(candidato: Candidato) {
    try {
      await borrarCandidato(candidato.id)
      setRemovingId(candidato.id)
      return true
    } catch (err) {
      notify.error(describeSupabaseError(err, "No se pudo eliminar el candidato"))
      return false
    }
  }

  return (
    <TabsToolbarProvider value={toolbar}>
      <Tabs value={grupo} onValueChange={valor => { setGrupo(valor as Grupo); setPage(1) }}>
        {/* Teléfono: la pestaña y el botón de crear comparten el renglón, mitad y mitad. */}
        <TabsBar slotRef={setToolbar} className="max-md:flex-nowrap max-md:[&>[role=tablist]]:w-auto max-md:[&>[role=tablist]]:min-w-0 max-md:[&>[role=tablist]]:flex-1 max-md:[&>div:last-child]:flex-1 max-md:[&>div:last-child]:basis-0">
          <TabsList aria-label="Candidatos por etapa">
            {(esEscritorio ? GRUPOS : GRUPOS.slice(0, 1)).map(g => (
              <TabsTrigger key={g.value} value={g.value}>
                {g.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </TabsBar>
      </Tabs>
      <TabsToolbar>
        <HeaderSearch label="Buscar candidatos" placeholder="Buscar nombre, puesto o teléfono…" value={busqueda} onValueChange={valor => { setBusqueda(valor); setPage(1) }} />
        <Button size="sm" className="max-md:w-full" onClick={() => { setAbiertoId(null); setAgregando(true) }} aria-label="Nuevo candidato">
          <UserPlus aria-hidden="true" /><span className="md:hidden">Nuevo</span><span className="hidden @3xl:inline">Nuevo candidato</span>
        </Button>
      </TabsToolbar>

      {/* La ficha abierta va a la derecha de la tabla, dentro de la página. */}
      <div className="flex items-start">
      <div className="min-w-0 flex-1">
      {error ? (
        <ErrorState fullScreen={false} title="No se pudieron cargar los candidatos" description={error} primaryAction={{ label: "Reintentar", onClick: () => void cargar() }} />
      ) : !candidatos ? (
        <SkeletonList label="Cargando candidatos" />
      ) : filtrados.length === 0 ? (
        <EmptyState ilustracion={busqueda.trim() ? undefined : "credencial"}>{busqueda.trim() ? "Ningún candidato coincide con la búsqueda." : grupo === "activos" ? "No hay candidatos en proceso." : "Aún no hay candidatos."}</EmptyState>
      ) : (
        <Card ref={tablaRef} className="min-w-0 overflow-hidden">
          <Table className="table-fixed">
            <caption className="sr-only">Candidatos</caption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Candidato</TableHead>
                {!conFicha && <TableHead scope="col" className="hidden sm:table-cell">Puesto</TableHead>}
                {!conFicha && <TableHead scope="col" className="hidden w-52 lg:table-cell">Área</TableHead>}
                <TableHead scope="col" className="hidden w-32 sm:table-cell">Entrevista</TableHead>
                {!conFicha && <TableHead scope="col" className="hidden w-36 md:table-cell">Reclutador</TableHead>}
                {/* Ancho para el badge más largo ("Entrega de documentos" con ícono): los badges no se cortan. */}
                <TableHead scope="col" className="hidden w-56 sm:table-cell">Etapa</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibles.map(c => {
                if (c.id === removingId) return <RemovedTableRow key={c.id} colSpan={conFicha ? 3 : 6} label="Candidato eliminado" onDone={() => quitar(c.id)} />
                const etapa = etapaDe(c.etapa)
                return (
                  <TableRow key={c.id} marca={JSON.stringify(c)} data-state={c.id === ultimoId ? "selected" : undefined} className="cursor-pointer" onClick={() => abrir(c.id)}>
                    <TableCell>
                      <button type="button" onClick={event => { event.stopPropagation(); abrir(c.id) }}
                        className="block w-full rounded-md text-left">
                        {/* En celular solo número y nombre: el resto está en el registro del candidato. */}
                        <EmployeeCell numero={c.numero_empleado} nombre={c.nombre} />
                      </button>
                    </TableCell>
                    {!conFicha && <TableCell className="hidden truncate text-body-sm text-muted-foreground sm:table-cell">{nombrePropio(c.puesto)}</TableCell>}
                    {!conFicha && <TableCell className="hidden truncate text-body-sm text-muted-foreground lg:table-cell">{c.area ? nombrePropio(c.area) : "-"}</TableCell>}
                    <TableCell className="hidden text-body-sm sm:table-cell">{c.fecha_cita ? formatFechaCorta(c.fecha_cita) : "-"}</TableCell>
                    {!conFicha && <TableCell className="hidden truncate text-body-sm md:table-cell">{nombreReclutador(c.reclutador_id)}</TableCell>}
                    <TableCell className="hidden sm:table-cell"><Badge variant={etapa.variant} size="sm">{etapa.label}</Badge></TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          <TablePagination page={currentPage} pageSize={pageSize} total={filtrados.length} onPageChange={setPage} label="Paginación de candidatos" />
        </Card>
      )}

      </div>
      <NuevoCandidatoDialog open={agregando} candidatos={lista} onClose={() => setAgregando(false)}
        onCreado={candidato => { reemplazar(candidato); abrir(candidato.id) }} />
      <CandidatoPanel candidato={abierto} candidatos={lista} reclutadores={reclutadores ?? []} open={abierto !== null}
        onClose={cerrar} onSave={guardar} onContratar={contratar} onDelete={role === "dev" ? borrar : undefined} />
      </div>
    </TabsToolbarProvider>
  )
}
