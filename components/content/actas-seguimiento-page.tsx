"use client"

import { TablePagination } from "@/components/ui/table-pagination"
import { useState, useEffect } from "react"
import { Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { ModalBody, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  useActasSeguimiento,
  type ActaSeguimiento, type ActaEstatus,
} from "@/lib/hooks/useActasSeguimiento"
import { useRole } from "@/lib/hooks"
import { formatDate } from "@/lib/hooks/useNuevoIngreso"
import { notify } from "@/lib/notify"
import { cn } from "@/lib/utils"
import { EstatusSelect, sentenceCase } from "@/components/content/acta-form"
import { useFilasQueCaben } from "@/lib/hooks/useFilasQueCaben"

const PAGE_SIZE = 9
const HEAD = "whitespace-nowrap text-eyebrow uppercase"

function today(): string {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

/** La revisión ya pasó. */
function isVencido(fecha: string | null): boolean {
  if (!fecha) return false
  return fecha < today()
}

/** La revisión cae en los próximos 7 días. */
function isProximo(fecha: string | null): boolean {
  if (!fecha) return false
  const diff = (new Date(fecha).getTime() - new Date(today()).getTime()) / 86_400_000
  return diff >= 0 && diff <= 7
}

/** Estado de la revisión; solo importa mientras el acta no está cerrada. */
function revision(acta: ActaSeguimiento) {
  if (acta.estatus === "CERRADO") return { tone: "text-muted-foreground", label: null }
  if (isVencido(acta.fecha_seguimiento)) return { tone: "text-destructive", label: "Vencida" }
  if (isProximo(acta.fecha_seguimiento)) return { tone: "text-warning-deep", label: "Próxima" }
  return { tone: "text-muted-foreground", label: null }
}

function RevisionFecha({ acta }: { acta: ActaSeguimiento }) {
  const { tone, label } = revision(acta)
  if (!acta.fecha_seguimiento) return <span className="text-muted-foreground">-</span>
  return <span className={cn("tabular-nums", tone)}>
    <time dateTime={acta.fecha_seguimiento}>{formatDate(acta.fecha_seguimiento)}</time>
    {label && <span className="sr-only"> ({label})</span>}
  </span>
}

function EstatusBadge({ estatus }: { estatus: ActaEstatus }) {
  return <Badge variant={estatus === "CERRADO" ? "secondary" : "outline"} size="sm">{sentenceCase(estatus)}</Badge>
}

function ActaDetalle({ acta, canEdit, canDelete, onClose, onChangeEstatus, onDelete }: {
  acta: ActaSeguimiento
  canEdit: boolean
  canDelete: boolean
  onClose: () => void
  onChangeEstatus: (id: string, estatus: ActaEstatus) => void
  onDelete: (id: string) => void
}) {
  const { label } = revision(acta)
  return <ResponsiveShell open onClose={onClose} title="Acta administrativa" description={`Registrada el ${formatDate(acta.fecha)}`} size="sm">
    <ModalHeader title="Acta administrativa" onClose={onClose} />
    <ModalBody className="space-y-4">
      <dl className="grid grid-cols-2 gap-4">
        <div>
          <dt className="text-label-sm text-muted-foreground">Fecha</dt>
          <dd className="text-body-md tabular-nums text-foreground">{formatDate(acta.fecha)}</dd>
        </div>
        <div>
          <dt className="text-label-sm text-muted-foreground">Revisión</dt>
          <dd className="text-body-md"><RevisionFecha acta={acta} />{label && <span aria-hidden="true" className={cn("ml-1", revision(acta).tone)}>· {label}</span>}</dd>
        </div>
        <div className="col-span-2">
          <dt className="text-label-sm text-muted-foreground">Descripción</dt>
          <dd className="whitespace-pre-line break-words text-body-md text-foreground">{acta.descripcion || "Sin descripción"}</dd>
        </div>
        {!canEdit && <div>
          <dt className="text-label-sm text-muted-foreground">Estatus</dt>
          <dd><EstatusBadge estatus={acta.estatus} /></dd>
        </div>}
      </dl>
      {canEdit && <div className="flex items-end gap-2 border-t pt-4">
        <div className="min-w-0 flex-1 space-y-2 sm:max-w-56">
          <Label htmlFor={`acta-estatus-${acta.id}`}>Estatus</Label>
          <EstatusSelect id={`acta-estatus-${acta.id}`} value={acta.estatus} onChange={estatus => onChangeEstatus(acta.id, estatus)} />
        </div>
        {canDelete && <Button type="button" variant="ghost" size="icon" className="ml-auto text-destructive hover:text-destructive"
          onClick={() => onDelete(acta.id)} aria-label="Eliminar registro">
          <Trash2 aria-hidden="true" />
        </Button>}
      </div>}
    </ModalBody>
  </ResponsiveShell>
}

export interface ActasSeguimientoPageProps {
  numeroEmpleado: string
}

export function ActasSeguimientoPage({ numeroEmpleado }: ActasSeguimientoPageProps) {
  const { canCapturePlantilla, canEdit } = useRole()
  const { loading, fetchByEmpleado, update, remove } = useActasSeguimiento()

  const [records, setRecords] = useState<ActaSeguimiento[]>([])
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  // Con otro empleado, la lista se vacía durante el render; el efecto solo pide sus actas.
  const [registrosDe, setRegistrosDe] = useState(numeroEmpleado)
  if (registrosDe !== numeroEmpleado) {
    setRegistrosDe(numeroEmpleado)
    setRecords([])
    setPage(1)
  }

  useEffect(() => {
    let active = true
    void fetchByEmpleado(numeroEmpleado).then(data => { if (active) setRecords(data) })
    return () => { active = false }
  }, [fetchByEmpleado, numeroEmpleado])

  const handleChangeEstatus = async (id: string, estatus: ActaEstatus) => {
    const result = await update(id, { estatus })
    if (result.success) {
      setRecords(prev => prev.map(r => r.id === id ? { ...r, estatus } : r))
    } else {
      notify.error(result.error ?? "No se pudo cambiar el estatus")
    }
  }

  const handleDelete = async (id: string) => {
    const ok = await notify.confirm({
      title: "Eliminar registro",
      description: "No se puede deshacer.",
      confirmLabel: "Eliminar",
      size: "xs",
      tone: "destructive",
    })
    if (!ok) return
    const result = await remove(id)
    if (result.success) {
      setSelectedId(null)
      setRecords(prev => prev.filter(r => r.id !== id))
    } else {
      notify.error(result.error ?? "No se pudo eliminar")
    }
  }

  const vencidos = records.filter(r => isVencido(r.fecha_seguimiento) && r.estatus !== "CERRADO").length
  const [tablaRef, pageSize] = useFilasQueCaben(PAGE_SIZE)
  const totalPages = Math.max(1, Math.ceil(records.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const visibleRecords = records.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const selected = records.find(r => r.id === selectedId) ?? null

  return (
    <>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-end gap-2">
            {vencidos > 0 && <Badge variant="destructive" size="sm" className="tabular-nums">{vencidos} {vencidos === 1 ? "revisión vencida" : "revisiones vencidas"}</Badge>}
        </div>

        {loading ? (
          <div className="space-y-2" role="status" aria-label="Cargando actas">
            {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-(--control-height) w-full" />)}
          </div>
        ) : records.length === 0 ? (
          <p className="rounded-xl border border-dashed px-(--card-padding) py-12 text-center text-body-md text-muted-foreground">
            No hay actas administrativas para este empleado.
          </p>
        ) : (
          <Card ref={tablaRef} className="overflow-hidden">
            <Table className="table-fixed">
              <caption className="sr-only">Actas administrativas de #{numeroEmpleado}</caption>
              <TableHeader className="bg-muted/50">
                <TableRow className="hover:bg-transparent">
                  <TableHead scope="col" className={HEAD}>Descripción</TableHead>
                  <TableHead scope="col" className={cn(HEAD, "hidden w-28 sm:table-cell")}>Fecha</TableHead>
                  <TableHead scope="col" className={cn(HEAD, "hidden w-28 sm:table-cell")}>Revisión</TableHead>
                  <TableHead scope="col" className={cn(HEAD, "w-32")}>Estatus</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleRecords.map(acta => (
                  <TableRow key={acta.id} className="cursor-pointer" onClick={() => setSelectedId(acta.id)}>
                    <TableCell>
                      <button type="button" onClick={event => { event.stopPropagation(); setSelectedId(acta.id) }}
                        className="block w-full truncate rounded-sm text-left text-label-sm text-foreground">
                        {acta.descripcion || "Sin descripción"}
                      </button>
                      <span className="block truncate text-body-sm tabular-nums text-muted-foreground sm:hidden">
                        {formatDate(acta.fecha)}{acta.fecha_seguimiento && <> · Revisión <RevisionFecha acta={acta} /></>}
                      </span>
                    </TableCell>
                    <TableCell className="hidden text-body-sm tabular-nums text-muted-foreground sm:table-cell">
                      <time dateTime={acta.fecha}>{formatDate(acta.fecha)}</time>
                    </TableCell>
                    <TableCell className="hidden text-body-sm sm:table-cell"><RevisionFecha acta={acta} /></TableCell>
                    <TableCell><EstatusBadge estatus={acta.estatus} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <TablePagination page={currentPage} pageSize={pageSize} total={records.length} onPageChange={setPage} label="Paginación de actas" />
          </Card>
        )}
      </div>

      {selected && (
        <ActaDetalle acta={selected} canEdit={canCapturePlantilla} canDelete={canEdit}
          onClose={() => setSelectedId(null)} onChangeEstatus={handleChangeEstatus} onDelete={handleDelete} />
      )}
    </>
  )
}
