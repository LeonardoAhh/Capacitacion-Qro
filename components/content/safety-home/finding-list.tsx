"use client"

import { useMemo, useState } from "react"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { RemovedTableRow } from "@/components/ui/removed-item"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableSortButton,
  tableAriaSort,
  type TableSortDirection,
} from "@/components/ui/table"
import { TablePagination } from "@/components/ui/table-pagination"
import { formatFechaTabla, textoAISO } from "@/lib/fechas"
import { useFilasQueCaben } from "@/lib/hooks/useFilasQueCaben"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { cn } from "@/lib/utils"
import { findingDueDate, isFindingOverdue, type FindingPreview, type FindingStatus } from "./finding-constraints"
import { FindingActionsMenu, FindingBadges } from "./finding-parts"
import { Pista } from "@/components/ui/tooltip"

const PAGE_SIZE = 10

type SortField = "status" | "title" | "area" | "date" | "due"

const STATUS_RANK: Record<FindingStatus, number> = {
  Abierto: 1,
  "En seguimiento": 2,
  Cerrado: 3,
}

function statusSortKey(finding: FindingPreview): [number, string] {
  const rank = isFindingOverdue(finding) ? 0 : STATUS_RANK[finding.status]
  return [rank, findingDueDate(finding) ?? "9999-99-99"]
}

function compareFindings(a: FindingPreview, b: FindingPreview, field: SortField): number {
  switch (field) {
    case "status": {
      const [rankA, dueA] = statusSortKey(a)
      const [rankB, dueB] = statusSortKey(b)
      return rankA - rankB || dueA.localeCompare(dueB)
    }
    case "title":
      return a.title.localeCompare(b.title, "es", { sensitivity: "base" })
    case "area":
      return a.areas.join(", ").localeCompare(b.areas.join(", "), "es", { sensitivity: "base" })
    case "date":
      return (textoAISO(a.date) ?? "").localeCompare(textoAISO(b.date) ?? "")
    case "due":
      return (findingDueDate(a) ?? "9999-99-99").localeCompare(findingDueDate(b) ?? "9999-99-99")
  }
}

function sortTitle(label: string, direction: TableSortDirection): string {
  if (direction === "asc") return `Ordenar ${label} descendente`
  if (direction === "desc") return `Quitar orden de ${label}`
  return `Ordenar ${label} ascendente`
}

/**
 * Columnas por ancho de pantalla, con ancho fijo y contenido en una línea
 * (recortado con "…"): Hallazgo toma el resto y nada provoca scroll horizontal.
 * Con el panel de detalle abierto (`narrow`) solo quedan estatus, hallazgo y acciones.
 */
function columns(narrow: boolean) {
  return {
    status: "hidden w-72 md:table-cell",
    area: narrow ? "hidden" : "hidden w-48 lg:table-cell",
    date: narrow ? "hidden" : "hidden w-36 xl:table-cell",
    due: narrow ? "hidden" : "hidden w-36 xl:table-cell",
  }
}

const HEAD = "whitespace-nowrap text-eyebrow uppercase"

interface FindingListProps {
  findings: FindingPreview[]
  selectedId: string | null
  /** El panel de detalle ocupa el costado. */
  narrow: boolean
  onSelect: (finding: FindingPreview) => void
  canEdit: boolean
  onView: (finding: FindingPreview) => void
  onManageCompletion: (finding: FindingPreview) => void
  onToggleClosed: (finding: FindingPreview) => void
  /** Hallazgo recién borrado: su fila muestra el aviso y cae antes de salir de la lista. */
  removingId?: string | null
  onRemoved?: (id: string) => void
}

export function FindingList({ findings, selectedId, narrow, onSelect, canEdit, onView, onManageCompletion, onToggleClosed, removingId = null, onRemoved }: FindingListProps) {
  const [tableCardRef, pageSize] = useFilasQueCaben(PAGE_SIZE)
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState<{ field: SortField; direction: Exclude<TableSortDirection, null> } | null>(null)

  const toggleSort = (field: SortField) => {
    setPage(1)
    setSort((current) => {
      if (!current || current.field !== field) return { field, direction: "asc" }
      if (current.direction === "asc") return { field, direction: "desc" }
      return null
    })
  }

  const directionOf = (field: SortField): TableSortDirection =>
    sort?.field === field ? sort.direction : null

  const sortedFindings = useMemo(() => {
    if (!sort) return findings
    const factor = sort.direction === "asc" ? 1 : -1
    return [...findings].sort((a, b) => compareFindings(a, b, sort.field) * factor)
  }, [findings, sort])

  const totalPages = Math.max(1, Math.ceil(sortedFindings.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const visibleFindings = sortedFindings.slice((safePage - 1) * pageSize, safePage * pageSize)
  const col = columns(narrow)
  return (
    <Card ref={tableCardRef} className="min-w-0 overflow-hidden">
      <Table className="table-fixed">
        <TableHeader className="bg-muted/50">
          <TableRow className="hover:bg-transparent">
            <TableHead className={cn(col.status, HEAD)} aria-sort={tableAriaSort(directionOf("status"))}>
              <TableSortButton direction={directionOf("status")} onClick={() => toggleSort("status")} title={sortTitle("estatus y plazo", directionOf("status"))}>
                Estatus · Plazo
              </TableSortButton>
            </TableHead>
            <TableHead className={HEAD} aria-sort={tableAriaSort(directionOf("title"))}>
              <TableSortButton direction={directionOf("title")} onClick={() => toggleSort("title")} title={sortTitle("hallazgo", directionOf("title"))}>
                Hallazgo
              </TableSortButton>
            </TableHead>
            <TableHead className={cn(col.area, HEAD)} aria-sort={tableAriaSort(directionOf("area"))}>
              <TableSortButton direction={directionOf("area")} onClick={() => toggleSort("area")} title={sortTitle("área", directionOf("area"))}>
                Área
              </TableSortButton>
            </TableHead>
            <TableHead className={cn(col.date, HEAD)} aria-sort={tableAriaSort(directionOf("date"))}>
              <TableSortButton direction={directionOf("date")} onClick={() => toggleSort("date")} title={sortTitle("fecha", directionOf("date"))}>
                Detectado
              </TableSortButton>
            </TableHead>
            <TableHead className={cn(col.due, HEAD)} aria-sort={tableAriaSort(directionOf("due"))}>
              <TableSortButton direction={directionOf("due")} onClick={() => toggleSort("due")} title={sortTitle("vencimiento", directionOf("due"))}>
                Vence
              </TableSortButton>
            </TableHead>
            {canEdit && <TableHead className="w-14 px-1"><span className="sr-only">Acciones</span></TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {visibleFindings.map((finding) => {
            if (finding.id === removingId) {
              return <RemovedTableRow key={finding.id} colSpan={canEdit ? 6 : 5} label="Hallazgo eliminado" onDone={() => onRemoved?.(finding.id)} />
            }
            const selected = finding.id === selectedId
            const detectedIso = textoAISO(finding.date)
            const dueIso = findingDueDate(finding)
            const overdue = isFindingOverdue(finding)
            return (
              <TableRow key={finding.id} data-state={selected ? "selected" : undefined}
                className="cursor-pointer" onClick={() => onSelect(finding)}>
                <TableCell className={col.status}>
                  <FindingBadges finding={finding} className="flex-nowrap items-center gap-1.5" />
                </TableCell>
                <TableCell>
                  {/* El botón da acceso con teclado; toda la fila también responde al clic. */}
                  <button type="button" aria-current={selected || undefined}
                    className="block w-full min-w-0 rounded-sm text-left"
                    onClick={(event) => { event.stopPropagation(); onSelect(finding) }}>
                    <span className="block truncate text-label-sm text-foreground">{finding.title}</span>
                  </button>
                  <FindingBadges finding={finding} className="mt-2 md:hidden" />
                </TableCell>
                <TableCell className={col.area}>
                  <Pista texto={finding.areas.map(area => nombrePropio(area)).join(", ")}><span
                    className="block truncate text-body-sm text-muted-foreground"
                  >
                    {finding.areas.map(area => nombrePropio(area)).join(", ")}
                  </span></Pista>
                </TableCell>
                <TableCell className={cn(col.date, "whitespace-nowrap text-body-sm tabular-nums text-foreground")}>
                  {detectedIso ? formatFechaTabla(detectedIso) : finding.date}
                </TableCell>
                <TableCell className={cn(col.due, "whitespace-nowrap text-body-sm tabular-nums", overdue ? "text-destructive" : dueIso ? "text-foreground" : "text-muted-foreground")}>
                  {dueIso ? formatFechaTabla(dueIso) : "-"}
                </TableCell>
                {canEdit && (
                  <TableCell className="px-1 py-0 text-center" onClick={(event) => event.stopPropagation()}>
                    <FindingActionsMenu finding={finding} onView={onView} onManageCompletion={onManageCompletion} onToggleClosed={onToggleClosed} />
                  </TableCell>
                )}
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      <TablePagination
        page={safePage}
        pageSize={pageSize}
        total={findings.length}
        onPageChange={setPage}
        label="hallazgos"
      />
    </Card>
  )
}

export function FindingListSkeleton() {
  return (
    <Card
      role="status"
      aria-label="Cargando hallazgos"
      className="divide-y divide-border overflow-hidden"
    >
      <span className="sr-only">Cargando hallazgos…</span>
      {Array.from({ length: 4 }, (_, row) => (
        <div key={row} className="grid gap-2 px-(--table-cell-padding-x) py-(--table-cell-padding-y)">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-3 w-2/3" />
        </div>
      ))}
    </Card>
  )
}
