"use client"
import { EmptyState } from "@/components/ui/empty-state"

import { TablePagination } from "@/components/ui/table-pagination"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useState, useCallback, useMemo } from "react"
import { Briefcase, Building2, BadgeAlert, Pencil, Plus, Trash2 } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { HeaderSearch } from "@/components/ui/header-search"
import { TabsToolbar } from "@/components/ui/tabs-toolbar"
import {
  FilterBar,
  SINGLE_FILTER_OPERATORS,
  type Filter,
  type FilterFieldDef,
} from "@/components/ui/filter-token-bar"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { RemovedTableRow } from "@/components/ui/removed-item"
import { useRole } from "@/lib/hooks"
import { PreguntaExamenFicha } from "@/components/content/pregunta-examen-ficha"
import { usePuestosExamen, type PreguntaExamen, type PreguntaInsert, type PuestoExamen } from "@/lib/hooks/useExamenes"
import { useCatalogoOrganizacional } from "@/lib/hooks/useCatalogoOrganizacional"
import { notify } from "@/lib/notify"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { useFilasQueCaben } from "@/lib/hooks/useFilasQueCaben"

const FILTER_ALL = "all"

function examenFilterFields(departamentos: string[], puestos: readonly PuestoExamen[]): FilterFieldDef[] {
  return [
    {
      id: "departamento",
      label: "Departamento",
      icon: <Building2 aria-hidden="true" />,
      operators: SINGLE_FILTER_OPERATORS,
      options: departamentos.map((d) => ({ value: d, label: nombrePropio(d) })),
    },
    {
      id: "puesto",
      label: "Puesto",
      icon: <Briefcase aria-hidden="true" />,
      operators: SINGLE_FILTER_OPERATORS,
      // El mismo nombre de puesto puede estar en varios departamentos: se distingue con el suyo.
      options: puestos.map((p) => ({ value: p.id, label: `${nombrePropio(p.nombre)} · ${nombrePropio(p.departamento)}` })),
    },
  ]
}
const RESPUESTA_LABELS: Record<string, string> = { a: "A", b: "B", c: "C" }
const PAGE_SIZE = 9

interface ExamenesContentProps {
  preguntas: PreguntaExamen[]
  loading: boolean
  error: string | null
  /** Conteo total del banco (independiente del filtro), mostrado en el estado inicial. */
  totalBanco?: number | null
  onBuscar: (term: string, departamento?: string) => void
  onCrear: (pregunta: PreguntaInsert) => Promise<PreguntaExamen>
  onActualizar: (id: string, cambios: Partial<PreguntaInsert>) => Promise<PreguntaExamen>
  onEliminar: (id: string) => Promise<void>
  /** Quita de la lista una pregunta ya borrada, al terminar la animación de su fila. */
  onQuitar: (id: string) => void
}

/** Pregunta en la ficha: `id` null crea una nueva; `n` reinicia la ficha en cada apertura. */
type Editor = { id: string | null; initial: PreguntaInsert | null; n: number }

export default function ExamenesContent({
  preguntas, loading, error, totalBanco = null, onBuscar, onCrear, onActualizar, onEliminar, onQuitar,
}: ExamenesContentProps) {
  const { isReadOnly } = useRole()
  const { catalogo } = useCatalogoOrganizacional()
  const departamentos = useMemo(() => Object.keys(catalogo.jerarquia), [catalogo])
  const puestos = usePuestosExamen()
  const nombrePuesto = useMemo(() => new Map(puestos.map(p => [p.id, p.nombre])), [puestos])
  const filterFields = useMemo(() => examenFilterFields(departamentos, puestos), [departamentos, puestos])
  const [searchTerm, setSearchTerm] = useState("")
  const [departamento, setDepartamento] = useState(FILTER_ALL)
  // La ficha conserva la última pregunta mientras se cierra (animación); `abierta` dice si se ve.
  const [editor, setEditor] = useState<Editor | null>(null)
  const [abierta, setAbierta] = useState(false)
  const [puesto, setPuesto] = useState<string | null>(null)
  // Pregunta recién borrada: su fila muestra el aviso y cae antes de salir de la lista.
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [page, setPage] = useState(1)

  // El banco se consulta con texto, con departamento o con ambos.
  const depFiltro = departamento === FILTER_ALL ? undefined : departamento
  const consultando = searchTerm.trim() !== "" || depFiltro !== undefined
  const [tablaRef, pageSize] = useFilasQueCaben(PAGE_SIZE)
  // El puesto filtra lo ya consultado: las preguntas ligadas a ese puesto.
  const visibles = puesto ? preguntas.filter(p => p.puestos.includes(puesto)) : preguntas
  const totalPages = Math.max(1, Math.ceil(visibles.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const paginadas = visibles.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  const consultar = useCallback((term: string, dep: string | undefined) => {
    setPage(1)
    onBuscar(term, dep)
  }, [onBuscar])

  const changeDepartamento = (value: string) => {
    setDepartamento(value)
    consultar(searchTerm, value === FILTER_ALL ? undefined : value)
  }

  const abrir = (id: string | null, initial: PreguntaInsert | null) => {
    setEditor(actual => ({ id, initial, n: (actual?.n ?? 0) + 1 }))
    setAbierta(true)
  }

  const openEdit = ({ id, created_at: _creada, ...p }: PreguntaExamen) => {
    // Normalizar departamento a mayúsculas para que coincida con el catálogo
    const depUpper = p.departamento.toUpperCase()
    abrir(id, { ...p, departamento: departamentos.find(d => d === depUpper) ?? p.departamento })
  }

  // Crear y editar se guardan al final del asistente; la ficha se cierra al guardar.
  const handleSave = async (form: PreguntaInsert) => {
    if (!editor) return
    if (editor.id) await onActualizar(editor.id, form)
    else await onCrear(form)
    setAbierta(false)
    if (consultando) onBuscar(searchTerm, depFiltro)
  }

  const handleDelete = async (id: string) => {
    const confirmed = await notify.confirm({
      title: "¿Eliminar pregunta?",
      description: "Se eliminará la pregunta del banco. No se puede deshacer.",
      confirmLabel: "Eliminar",
      tone: "destructive",
    })
    if (!confirmed) return
    try {
      await onEliminar(id)
      // La fila muestra "Pregunta eliminada" y cae (RemovedTableRow) antes de salir de la lista.
      setRemovingId(id)
    } catch (cause) {
      notify.error(describeSupabaseError(cause, "No se pudo eliminar la pregunta"))
    }
  }

  const filtros = useMemo<Filter[]>(() => [
    ...(departamento !== FILTER_ALL ? [{ id: "dept", field: "departamento", operator: "is", values: [departamento] }] : []),
    ...(puesto ? [{ id: "puesto", field: "puesto", operator: "is", values: [puesto] }] : []),
  ], [departamento, puesto])

  return (
    <div className="space-y-4">
      <TabsToolbar>
        <HeaderSearch
          label="Buscar preguntas"
          placeholder="Buscar por pregunta u opción…"
          value={searchTerm}
          onValueChange={setSearchTerm}
          onSearch={term => consultar(term, depFiltro)}
          loading={loading}
        />
        {/* mr-auto: el filtro se va a la esquina izquierda; la acción y la paginación quedan a la derecha. */}
        <div className="mr-auto">
          <FilterBar
            fields={filterFields}
            value={filtros}
            onChange={(next) => {
              const dep = next.find(f => f.field === "departamento")?.values[0] ?? FILTER_ALL
              setPuesto(next.find(f => f.field === "puesto")?.values[0] ?? null)
              setPage(1)
              if (dep !== departamento) changeDepartamento(dep)
            }}
            aria-label="Filtros de preguntas"
          />
        </div>
        <Button size="sm" onClick={() => abrir(null, null)} disabled={isReadOnly} aria-label="Nueva pregunta">
          <Plus aria-hidden="true" />
          <span className="hidden @3xl:inline">Nueva pregunta</span>
        </Button>
      </TabsToolbar>

      {error && (
        <Alert variant="destructive"><BadgeAlert aria-hidden="true" className="size-4" /><AlertDescription>{error}</AlertDescription></Alert>
      )}

      {/* La ficha va a la derecha de la tabla y empieza a su altura. */}
      <div className="flex min-w-0 items-start">
      <div className="min-w-0 flex-1">
      {!consultando ? (
        <EmptyState>
          {totalBanco === null
            ? "Busca una pregunta o filtra por departamento."
            : totalBanco === 0
              ? "El banco está vacío. Crea la primera pregunta."
              : `${totalBanco.toLocaleString("es-MX")} ${totalBanco === 1 ? "pregunta" : "preguntas"} en el banco. Busca o filtra por departamento.`}
        </EmptyState>
      ) : loading ? (
        <div className="space-y-2" role="status" aria-label="Cargando preguntas">
          {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-(--control-height) w-full" />)}
        </div>
      ) : visibles.length === 0 ? (
        <EmptyState>
          No se encontraron preguntas.
        </EmptyState>
      ) : (
        <Card ref={tablaRef} className="overflow-hidden">
          <Table className="table-fixed">
            <caption className="sr-only">Banco de preguntas</caption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Pregunta</TableHead>
                <TableHead scope="col" className="hidden w-44 md:table-cell">Departamento</TableHead>
                <TableHead scope="col" className="hidden w-44 lg:table-cell">Puesto</TableHead>
                <TableHead scope="col" className="w-28 text-center">Respuesta</TableHead>
                <TableHead className="w-24 px-1"><span className="sr-only">Acciones</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginadas.map(p => p.id === removingId ? (
                <RemovedTableRow key={p.id} colSpan={5} label="Pregunta eliminada"
                  onDone={() => { onQuitar(p.id); setRemovingId(current => current === p.id ? null : current) }} />
              ) : (
                <TableRow key={p.id}>
                  <TableCell>
                    <span className="block truncate text-label-sm text-foreground">{p.pregunta}</span>
                    <span className="block truncate text-body-sm text-muted-foreground md:hidden">{nombrePropio(p.departamento)}</span>
                  </TableCell>
                  <TableCell className="hidden truncate text-body-sm text-muted-foreground md:table-cell">{nombrePropio(p.departamento)}</TableCell>
                  <TableCell className="hidden truncate text-body-sm text-muted-foreground lg:table-cell"
                    title={p.puestos.length > 1 ? p.puestos.map(id => nombrePropio(nombrePuesto.get(id) ?? "")).join(", ") : undefined}>
                    {p.puestos.length === 0 ? "Todos" : p.puestos.length === 1 ? nombrePropio(nombrePuesto.get(p.puestos[0]) ?? "") : `${p.puestos.length} puestos`}
                  </TableCell>
                  <TableCell className={p.tipo === "abierta" ? "text-center text-body-sm text-muted-foreground" : "text-center text-label-sm text-foreground"}>
                    {p.tipo === "abierta" ? "Abierta" : p.respuesta_correcta ? RESPUESTA_LABELS[p.respuesta_correcta] : "-"}
                  </TableCell>
                  <TableCell className="px-1 py-0">
                    <div className="flex justify-end">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(p)} disabled={isReadOnly} aria-label="Editar pregunta">
                        <Pencil aria-hidden="true" />
                      </Button>
                      <Button destructive variant="ghost" size="icon" onClick={() => void handleDelete(p.id)} disabled={isReadOnly} aria-label="Eliminar pregunta">
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <TablePagination page={currentPage} pageSize={pageSize} total={visibles.length} onPageChange={setPage} label="Paginación de preguntas" />
        </Card>
      )}
      </div>
      {editor && (
        <PreguntaExamenFicha key={editor.n} open={abierta} initial={editor.initial} departamentos={departamentos} puestos={puestos}
          readOnly={isReadOnly} onClose={() => setAbierta(false)} onSave={handleSave} />
      )}
      </div>

    </div>
  )
}
