"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableHeader } from "@/components/ui/table"
import { EmpleadoHeader, EmpleadoRow, SkeletonRow } from "@/components/content/recontratacion-employee-row"
import { CompactPager } from "@/components/ui/compact-pager"
import { HeaderSearch } from "@/components/ui/header-search"
import { RecontratacionFilters } from "@/components/content/recontratacion-filters"
import { RecontratacionPrintDialog } from "@/components/content/recontratacion-print-dialog"
import { PAGE_SIZE, sortByTermino } from "@/components/content/recontratacion-logic"
import { useNuevoIngreso, type NuevoIngreso } from "@/lib/hooks"

export default function RecontratacionContent() {
  const { loading, fetchAll } = useNuevoIngreso()

  const [records, setRecords] = useState<NuevoIngreso[]>([])
  const [search, setSearch] = useState("")
  const [filterDept, setFilterDept] = useState("all")
  const [pageElegida, setPage] = useState(1)
  // Registro cuyo formato se va a imprimir: primero se eligen las opciones en un modal.
  const [imprimiendo, setImprimiendo] = useState<{ numero: string; nombre: string } | null>(null)

  useEffect(() => {
    let active = true
    void fetchAll().then(rows => { if (active) setRecords(rows) })
    return () => { active = false }
  }, [fetchAll])

  const departments = useMemo(
    () =>
      Array.from(
        new Set(records.map((record) => record.departamento).filter((department): department is string => !!department)),
      ).sort(),
    [records],
  )

  const filtered = useMemo(() => {
    const query = search.toLowerCase().trim()
    return records
      .filter((record) => {
        if (record.tipo_contrato === "Indeterminado") return false
        const matchesSearch =
          !query ||
          record.nombre.toLowerCase().includes(query) ||
          (record.numero ?? "").toLowerCase().includes(query) ||
          (record.puesto ?? "").toLowerCase().includes(query) ||
          (record.departamento ?? "").toLowerCase().includes(query)
        const matchesDepartment = filterDept === "all" || record.departamento === filterDept
        return matchesSearch && matchesDepartment
      })
      .sort(sortByTermino)
  }, [records, search, filterDept])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  // Si el filtro deja menos páginas, se muestra la última que existe.
  const page = Math.min(pageElegida, pageCount)
  const paged = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filtered, page],
  )

  // Buscar o filtrar regresa a la primera página.
  useAlCambiar(search, () => setPage(1))
  useAlCambiar(filterDept, () => setPage(1))

  // Estable: el modal lo usa como oyente de "afterprint".
  const cerrarImpresion = useCallback(() => setImprimiendo(null), [])
  const imprimir = useCallback((numero: string) => {
    setImprimiendo({ numero, nombre: records.find(record => record.numero === numero)?.nombre ?? "" })
  }, [records])

  const hasFilters = search.trim() !== "" || filterDept !== "all"
  const clearFilters = () => {
    setSearch("")
    setFilterDept("all")
  }

  return (
    <div className="grid gap-4 dense:gap-3">

      {/* La búsqueda va en el header; aquí, filtro a la izquierda y paginación a la derecha. */}
      <HeaderSearch label="Buscar empleado" placeholder="Nombre, número, puesto…" value={search} onValueChange={setSearch} />
      <RecontratacionFilters
        departments={departments}
        filterDepartment={filterDept}
        onDepartmentChange={setFilterDept}
        hasFilters={hasFilters}
        onClear={clearFilters}
        pager={!loading && <CompactPager label="Paginación de empleados" page={page} totalPages={pageCount} onPageChange={setPage} />}
      />

      {!loading && filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card p-(--card-padding) py-10 text-muted-foreground" role="status">
          <p className="text-center text-body-md">
            {hasFilters ? "Sin resultados para los filtros aplicados." : "No hay empleados de nuevo ingreso."}
          </p>
          {hasFilters && (
            <Button variant="outline" size="sm" className="touch-target" onClick={clearFilters}>
              Quitar filtros
            </Button>
          )}
        </div>
      ) : (
        <div className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
          <Table className="table-fixed" aria-label={loading ? "Cargando empleados" : "Contratos por vencer"} aria-busy={loading}>
            <TableHeader className="bg-muted/50">
              <EmpleadoHeader />
            </TableHeader>
            <TableBody>
              {loading
                ? Array.from({ length: PAGE_SIZE }, (_, index) => <SkeletonRow key={index} />)
                : paged.map((record) => <EmpleadoRow key={record.id} record={record} onImprimir={imprimir} />)}
            </TableBody>
          </Table>
        </div>
      )}
      {imprimiendo && <RecontratacionPrintDialog {...imprimiendo} onClose={cerrarImpresion} />}
    </div>
  )
}
