"use client"
import { EmptyState } from "@/components/ui/empty-state"

import React, { useState, useMemo, useCallback } from "react"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import Link from "next/link"
import {
  ChartNoAxesColumnIncreasing,
  CircleDot,
  SlidersHorizontal,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DEFAULT_FILTER_OPERATORS,
  FilterBar,
  matchesFilterTokens,
  type Filter,
  type FilterFieldDef,
} from "@/components/ui/filter-token-bar"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useRole } from "@/lib/hooks"
import { HeaderSearch } from "@/components/ui/header-search"
import type { ConfirmarPromocionInput, EmpleadoPromocion, ExamenPromocionInput, RegistrarPromocionInput } from "@/lib/promociones/types"
import { PROMOTION_DIALOG_COPY } from "@/lib/promociones/dialog-config"
import { notify } from "@/lib/notify"

import {
  isHabilitado,
  calcularAptitud,
} from "@/lib/promociones/utils"
import { PromFicha } from "./prom-ficha"
import { SIDE_PANEL_QUERY } from "@/components/ui/side-panel"
import { useMediaQuery } from "@/lib/hooks/useMediaQuery"
import { PromotionTable, PromotionTableSkeleton, usePromotionTables } from "./prom-table-rows"
import { DataTableColumnsMenu, type DataTableSort } from "@/components/ui/data-table"
import { getPromotionSortValue } from "@/lib/promociones/table-view"
import { APTITUD_LABEL } from "@/lib/promociones/table-config"
import { PROMOCIONES_REGLAS_PATH } from "@/lib/workspace-paths"

// Re-export types for backward compat (page.tsx may import from here)
export type { AptitudStatus, CursoRequerido, ReglaPromocion, EvaluacionDesempeño, EmpleadoPromocion } from "@/lib/promociones/types"

const PAGE_SIZE = 12

const ESTADOS_FILTRO = Object.entries(APTITUD_LABEL).map(([value, label]) => ({ value, label }))

const PROMOCION_FILTER_FIELDS: FilterFieldDef[] = [
  {
    id: "estado",
    label: "Estado",
    icon: <CircleDot aria-hidden="true" />,
    operators: DEFAULT_FILTER_OPERATORS,
    options: ESTADOS_FILTRO,
  },
]

export default function PromocionesContent({
  empleados,
  loading = false,
  promoverEmpleado,
  guardarExamen,
}: {
  empleados: EmpleadoPromocion[]
  loading?: boolean
  promoverEmpleado: (empleadoId: string, numero: string | undefined, nuevoPuesto: string, datos: ConfirmarPromocionInput) => Promise<void>
  guardarExamen: (numero: string, datos: ExamenPromocionInput) => Promise<void>
}) {
  const { isReadOnly } = useRole()
  const [busqueda, setBusqueda] = useState("")
  const [filters, setFilters] = useState<Filter[]>([])
  const [sort, setSort] = useState<DataTableSort>(null)
  const [pagina, setPagina] = useState(1)
  const [detalleId, setDetalleId] = useState<string | null>(null)

  const empleadosIndexados = useMemo(
    () =>
      [...empleados]
        .sort((a, b) => parseInt(a.numero ?? "0", 10) - parseInt(b.numero ?? "0", 10))
        .map((emp) => ({
          emp,
          aptitud: calcularAptitud(emp),
          conCategoria: isHabilitado(emp.puesto) || emp.regla != null,
          nombreLower: emp.nombre.toLowerCase(),
          puestoLower: emp.puesto.toLowerCase(),
          numeroStr: emp.numero ?? "",
        })),
    [empleados],
  )

  const todosOrdenados = useMemo(() => {
    const query = busqueda.trim().toLowerCase()
    const conCategoria: EmpleadoPromocion[] = []
    const sinCategoria: EmpleadoPromocion[] = []
    for (const item of empleadosIndexados) {
      if (!matchesFilterTokens(filters, (fieldId) => (fieldId === "estado" ? item.aptitud : null))) {
        continue
      }
      if (
        query !== "" &&
        !item.nombreLower.includes(query) &&
        !item.puestoLower.includes(query) &&
        !item.numeroStr.includes(query)
      ) {
        continue
      }
      if (item.conCategoria) conCategoria.push(item.emp)
      else sinCategoria.push(item.emp)
    }
    // Ordena dentro de cada grupo: los que no tienen categoría siguen en su propia tabla.
    if (sort) {
      const signo = sort.direction === "asc" ? 1 : -1
      const comparar = (a: EmpleadoPromocion, b: EmpleadoPromocion) => {
        const va = getPromotionSortValue(a, sort.columnId)
        const vb = getPromotionSortValue(b, sort.columnId)
        if (va === null || vb === null) return va === vb ? 0 : va === null ? 1 : -1
        return (typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "es")) * signo
      }
      conCategoria.sort(comparar)
      sinCategoria.sort(comparar)
    }
    return [...conCategoria, ...sinCategoria]
  }, [empleadosIndexados, busqueda, filters, sort])

  // Buscar o filtrar regresa a la primera página.
  useAlCambiar(busqueda, () => setPagina(1))
  useAlCambiar(filters, () => setPagina(1))
  useAlCambiar(sort, () => setPagina(1))

  const detalleEmpleado = useMemo(
    () => (detalleId ? empleados.find((emp) => emp.id === detalleId) ?? null : null),
    [empleados, detalleId],
  )
  const closeDetalle = useCallback(() => setDetalleId(null), [])

  // Si no aprueba, el intento se guarda y no hay cambio de puesto. Si aprueba no se guarda el
  // examen: promover reinicia los datos de examen para el nuevo puesto.
  async function registrarPromocion(emp: EmpleadoPromocion, { fechaInicio, examen }: RegistrarPromocionInput) {
    const regla = emp.regla
    if (!regla?.promocionA) return false
    if (examen && regla.minCalificacionExamen != null && (examen.calExamen ?? 0) < regla.minCalificacionExamen) {
      if (!emp.numero) throw new Error("El empleado no tiene N.N asignado")
      await guardarExamen(emp.numero, examen)
      notify.warning(PROMOTION_DIALOG_COPY.failedExam)
      return true
    }
    await promoverEmpleado(emp.id, emp.numero, regla.promocionA, { fechaInicio })
    return true
  }
  // Con la ficha junto a la tabla solo quedan Empleado y Estado: lo demás está en la ficha.
  const conFicha = useMediaQuery(SIDE_PANEL_QUERY) && detalleEmpleado !== null
  const { paginadosConCategoria, paginadosSinCategoria } = useMemo(() => {
    const slice = todosOrdenados.slice((pagina - 1) * PAGE_SIZE, pagina * PAGE_SIZE)
    const con: EmpleadoPromocion[] = []
    const sin: EmpleadoPromocion[] = []
    for (const emp of slice) {
      if (isHabilitado(emp.puesto) || emp.regla != null) con.push(emp)
      else sin.push(emp)
    }
    return { paginadosConCategoria: con, paginadosSinCategoria: sin }
  }, [todosOrdenados, pagina])

  const tablas = usePromotionTables({
    conCategoria: paginadosConCategoria,
    sinCategoria: paginadosSinCategoria,
    handlers: { onVerDetalle: (emp) => setDetalleId(emp.id) },
  })

  return (
    <>
    <div className="space-y-4">

      {/* La búsqueda va en el header (lupa). Barra: estado a la izquierda; descargar, reglas y
          página a la derecha. Reglas muestra su texto desde 36rem de ancho; el reporte está en las acciones rápidas. */}
      <HeaderSearch value={busqueda} onValueChange={setBusqueda} label="Buscar empleado, puesto o número"
        placeholder="Buscar empleado, puesto, número…" />
      <div className="@container">
      <div className="flex flex-wrap items-center gap-2">
        <FilterBar
          fields={PROMOCION_FILTER_FIELDS}
          value={filters}
          onChange={setFilters}
          disabled={loading}
          aria-label="Filtros de categorías"
        />
        <div className="ml-auto flex shrink-0 items-center gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button asChild variant="outline" size="sm">
                  <Link href={PROMOCIONES_REGLAS_PATH} aria-label="Reglas">
                    <SlidersHorizontal aria-hidden="true" />
                    <span className="hidden @xl:inline">Reglas</span>
                  </Link>
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Reglas</TooltipContent>
            </Tooltip>
            <DataTableColumnsMenu table={tablas.con} />
        </div>
      </div>
      </div>

      {/* Contenido principal; la ficha abierta va a la derecha de la tabla, dentro de la página. */}
      <div className="flex items-start">
      <div className="min-w-0 flex-1">
      {loading ? (
        <PromotionTableSkeleton table={tablas.con} rows={PAGE_SIZE} />
      ) : empleados.length === 0 ? (
        <EmptyState icon={<ChartNoAxesColumnIncreasing aria-hidden="true" className="size-6 text-muted-foreground" />}
          title="Sin datos de empleados"
          description="Carga los datos de empleados con sus evaluaciones de desempeño y el sistema calculará automáticamente la aptitud para promoción." />
      ) : todosOrdenados.length === 0 ? (
        <EmptyState>Sin resultados para los filtros aplicados</EmptyState>
      ) : (
        <PromotionTable tables={tablas} onRowClick={(emp) => setDetalleId(emp.id)} selectedRowId={detalleId} conFicha={conFicha}
          sort={sort} onSortChange={setSort}
          pagination={{ page: pagina, pageSize: PAGE_SIZE, total: todosOrdenados.length, onPageChange: setPagina, label: "Paginación de empleados" }} />
      )}
      </div>
      <PromFicha empleado={detalleEmpleado} open={detalleEmpleado !== null} isReadOnly={isReadOnly} onClose={closeDetalle}
        onRegistrar={registrarPromocion}
        onGuardarExamen={async (emp, datos) => {
          if (!emp.numero) throw new Error("El empleado no tiene N.N asignado")
          await guardarExamen(emp.numero, datos)
        }} />
      </div>
    </div>
    </>
  )
}
