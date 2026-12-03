"use client"

import { TablePagination } from "@/components/ui/table-pagination"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { BadgeAlert, History, Trash2 } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Card } from "@/components/ui/card"
import { folioExamen, formatFechaExamen, useHistorialExamenes } from "@/lib/hooks/useHistorialExamenes"
import { HeaderSearch } from "@/components/ui/header-search"
import { TabsToolbar } from "@/components/ui/tabs-toolbar"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { RemovedTableRow } from "@/components/ui/removed-item"
import { examenHojaHref } from "@/components/content/examenes-tabs"
import { cn } from "@/lib/utils"
import { notify } from "@/lib/notify"
import { useFilasQueCaben } from "@/lib/hooks/useFilasQueCaben"

// 9 filas de dos líneas caben con la barra superior en una pantalla de escritorio sin scroll.
const PAGE_SIZE = 9
const HEAD = "whitespace-nowrap text-eyebrow uppercase"

/** Historial: tabla de exámenes generados; cada fila abre su hoja de respuestas. */
export default function HistorialExamenesContent() {
  const router = useRouter()
  const { examenes, loading, error, buscar, eliminar, quitar } = useHistorialExamenes()
  // Examen recién borrado: su fila muestra "Examen eliminado" y cae (RemovedTableRow) antes de salir.
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState("")
  const [page, setPage] = useState(1)

  useEffect(() => {
    buscar("")
  }, [buscar])

  const [tablaRef, pageSize] = useFilasQueCaben(PAGE_SIZE)
  const totalPages = Math.max(1, Math.ceil(examenes.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const pageRows = examenes.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  return (
    <div className="space-y-4">
      {/* Búsqueda en el header; la página, en la línea de las pestañas. */}
      <TabsToolbar>
        <HeaderSearch
          label="Buscar exámenes"
          placeholder="Buscar por folio o nombre…"
          value={searchTerm}
          onValueChange={setSearchTerm}
          onSearch={value => { setPage(1); buscar(value) }}
          loading={loading}
        />
      </TabsToolbar>

      {loading ? (
        <Card className="overflow-hidden">
          <Table aria-label="Cargando exámenes" aria-busy="true" className="table-fixed">
            <TableHeader className="bg-muted/50">
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col" className={HEAD}>Empleado</TableHead>
                <TableHead scope="col" className={cn(HEAD, "hidden w-44 md:table-cell")}>Folio</TableHead>
                <TableHead scope="col" className={cn(HEAD, "w-28")}>Categoría</TableHead>
                <TableHead scope="col" className={cn(HEAD, "hidden w-44 lg:table-cell")}>Fecha</TableHead>
                <TableHead scope="col" className={cn(HEAD, "hidden w-24 text-right sm:table-cell")}>Preguntas</TableHead>
                <TableHead scope="col" className="w-14 px-1"><span className="sr-only">Eliminar</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {Array.from({ length: pageSize }, (_, index) => (
                <TableRow key={index} aria-hidden="true" className="hover:bg-transparent">
                  <TableCell>
                    <Skeleton className="h-4 w-48 max-w-full" />
                    <Skeleton className="mt-1.5 h-3.5 w-36 max-w-full" />
                  </TableCell>
                  <TableCell className="hidden w-44 md:table-cell"><Skeleton className="h-3.5 w-32" /></TableCell>
                  <TableCell className="w-28"><Skeleton className="h-3.5 w-20" /></TableCell>
                  <TableCell className="hidden w-44 lg:table-cell"><Skeleton className="h-3.5 w-32" /></TableCell>
                  <TableCell className="hidden w-24 sm:table-cell"><Skeleton className="ml-auto h-3.5 w-8" /></TableCell>
                  <TableCell className="w-14 px-1 text-center"><Skeleton className="mx-auto size-4 rounded-sm" /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      ) : error ? (
        <Alert variant="destructive"><BadgeAlert aria-hidden="true" className="size-4" /><AlertDescription>{error}</AlertDescription></Alert>
      ) : examenes.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed px-(--card-padding) py-12 text-center">
          <History className="size-6 text-muted-foreground" aria-hidden="true" />
          <p className="text-label-sm text-foreground">No se encontraron exámenes</p>
          <p className="text-body-sm text-muted-foreground">Los exámenes generados aparecerán aquí para consultar sus hojas de respuestas.</p>
        </div>
      ) : (
        <Card ref={tablaRef} className="overflow-hidden">
          <Table className="table-fixed">
            <caption className="sr-only">Exámenes generados</caption>
            <TableHeader className="bg-muted/50">
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col" className={HEAD}>Empleado</TableHead>
                <TableHead scope="col" className={cn(HEAD, "hidden w-44 md:table-cell")}>Folio</TableHead>
                <TableHead scope="col" className={cn(HEAD, "w-28")}>Categoría</TableHead>
                <TableHead scope="col" className={cn(HEAD, "hidden w-44 lg:table-cell")}>Fecha</TableHead>
                <TableHead scope="col" className={cn(HEAD, "hidden w-24 text-right sm:table-cell")}>Preguntas</TableHead>
                <TableHead scope="col" className="w-14 px-1"><span className="sr-only">Eliminar</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.map(ex => {
                const folio = folioExamen(ex)
                const href = examenHojaHref(ex.id)
                const nombre = ex.empleado?.nombre ?? "Empleado desconocido"
                if (ex.id === removingId) {
                  return <RemovedTableRow key={ex.id} colSpan={6} label="Examen eliminado"
                    onDone={() => { quitar(ex.id); setRemovingId(current => current === ex.id ? null : current) }} />
                }
                return (
                  <TableRow key={ex.id} className="cursor-pointer" onClick={() => router.push(href)}>
                    <TableCell>
                      {/* El enlace da acceso con teclado; toda la fila también abre la hoja. */}
                      <Link href={href} onClick={event => event.stopPropagation()}
                        className="block truncate rounded-sm text-label-sm text-foreground">
                        {nombre}
                      </Link>
                      <span className="block truncate text-body-sm text-muted-foreground md:hidden">{folio}</span>
                      <span className="hidden truncate text-body-sm text-muted-foreground md:block">
                        #{ex.empleado?.numero ?? "—"} · {nombrePropio(ex.departamento)}
                      </span>
                    </TableCell>
                    <TableCell className="hidden truncate text-body-sm tabular-nums text-foreground md:table-cell">{folio}</TableCell>
                    <TableCell className="text-body-sm text-foreground">Categoría {ex.categoria_destino}</TableCell>
                    <TableCell className="hidden truncate text-body-sm text-muted-foreground lg:table-cell">{formatFechaExamen(ex.created_at)}</TableCell>
                    <TableCell className="hidden text-right text-body-sm tabular-nums text-foreground sm:table-cell">{ex.preguntas.length}</TableCell>
                    <TableCell className="px-1 text-center" onClick={event => event.stopPropagation()}>
                      <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive"
                        aria-label={`Eliminar examen ${folio}`}
                        onClick={async () => {
                          const confirmed = await notify.confirm({
                            title: "Eliminar examen",
                            description: `Esta acción no se puede deshacer. Se eliminará el historial de este examen (Folio: ${folio}).`,
                            confirmLabel: "Eliminar",
                            tone: "destructive",
                            appearance: "minimal",
                          })
                          if (confirmed && await eliminar(ex.id)) setRemovingId(ex.id)
                        }}>
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          <TablePagination page={currentPage} pageSize={pageSize} total={examenes.length} onPageChange={setPage} label="Paginación de exámenes" />
        </Card>
      )}
    </div>
  )
}
