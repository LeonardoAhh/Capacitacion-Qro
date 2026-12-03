"use client"

import { TablePagination } from "@/components/ui/table-pagination"
import { Fragment, useCallback, useEffect, useMemo, useState } from "react"
import { BadgeAlert } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { useRegistrosPorDia } from "@/lib/hooks/useRegistrosPorDia"
import {
  capitalize, formatCount, formatMinutes, formatMonth, recordDate, tipoLabels,
  type RegistroPorDia, type RegistroPorDiaConfig, type ValoresDia,
} from "@/lib/plantilla/registros-por-dia"
import { useFilasQueCaben } from "@/lib/hooks/useFilasQueCaben"

const PAGE_SIZE = 9
const HEAD = "whitespace-nowrap text-eyebrow uppercase"

interface RegistrosPorDiaPageProps {
  config: RegistroPorDiaConfig
  numeroEmpleado: string
}

/** Registros por mes y día de un empleado; la captura se hace con el asistente de las acciones rápidas. */
export function RegistrosPorDiaPage({ config, numeroEmpleado }: RegistrosPorDiaPageProps) {
  const { loading, error, fetchByEmpleado, reloadByEmpleado } = useRegistrosPorDia(config)
  const [records, setRecords] = useState<RegistroPorDia[]>([])
  const [page, setPage] = useState(1)

  const load = useCallback(async () => {
    setRecords(await reloadByEmpleado(numeroEmpleado))
  }, [numeroEmpleado, reloadByEmpleado])

  useEffect(() => {
    let active = true
    void fetchByEmpleado(numeroEmpleado).then(data => {
      if (active) setRecords(data)
    })
    return () => {
      active = false
    }
  }, [fetchByEmpleado, numeroEmpleado])

  /** Total por mes; las filas se paginan por día y cada mes abre su grupo. */
  const monthTotals = useMemo(() => {
    const totals = new Map<string, ValoresDia>()
    for (const { mes, cantidad, minutos } of records) {
      const current = totals.get(mes) ?? { cantidad: 0, minutos: 0 }
      totals.set(mes, { cantidad: current.cantidad + cantidad, minutos: current.minutos + (minutos ?? 0) })
    }
    return totals
  }, [records])
  const [tablaRef, pageSize] = useFilasQueCaben(PAGE_SIZE)
  const totalPages = Math.max(1, Math.ceil(records.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const pageRows = records.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const columns = 2 + (config.conMinutos ? 1 : 0) + (config.tipos ? 1 : 0)

  const describe = ({ cantidad, minutos, tipos }: ValoresDia) => {
    const detalle = config.conMinutos ? formatMinutes(minutos) : tipoLabels(config, tipos).join(", ")
    return detalle ? `${formatCount(cantidad, config)} (${detalle})` : formatCount(cantidad, config)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
      </div>

      {loading ? (
        <div role="status" aria-label={`Cargando ${config.plural}`} className="space-y-2">
          {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} aria-hidden="true" className="h-(--control-height) w-full" />)}
        </div>
      ) : error ? (
        <Alert variant="destructive" className="grid gap-3">
          <BadgeAlert className="size-4" aria-hidden="true" />
          <AlertDescription>{error}</AlertDescription>
          <div>
            <Button type="button" variant="outline" size="sm" className="touch-target" onClick={() => void load()}>Reintentar</Button>
          </div>
        </Alert>
      ) : records.length === 0 ? (
        <p className="rounded-xl border border-dashed px-(--card-padding) py-12 text-center text-body-md text-muted-foreground">
          No hay días con {config.plural} para este empleado.
        </p>
      ) : (
        <Card ref={tablaRef} className="overflow-hidden">
          <Table className="table-fixed">
            <caption className="sr-only">{capitalize(config.plural)} de #{numeroEmpleado} por día</caption>
            <TableHeader className="bg-muted/50">
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col" className={HEAD}>Día</TableHead>
                <TableHead scope="col" className={cn(HEAD, "w-32 text-right")}>Cantidad</TableHead>
                {config.conMinutos && <TableHead scope="col" className={cn(HEAD, "w-32 text-right")}>Minutos</TableHead>}
                {config.tipos && <TableHead scope="col" className={HEAD}>Tipos</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.map((record, index) => {
                const opensMonth = index === 0 || pageRows[index - 1].mes !== record.mes
                const total = monthTotals.get(record.mes)
                return (
                  <Fragment key={recordDate(record)}>
                    {opensMonth && total && (
                      <TableRow className="bg-muted/30 hover:bg-muted/30">
                        <TableHead scope="colgroup" colSpan={columns} className="h-auto py-2">
                          <span className="flex items-baseline justify-between gap-4">
                            <span className="text-label-sm text-foreground">{formatMonth(record.mes)}</span>
                            <span className="text-body-sm font-normal tabular-nums text-muted-foreground">{describe(total)}</span>
                          </span>
                        </TableHead>
                      </TableRow>
                    )}
                    <TableRow>
                      <TableCell className="text-label-sm tabular-nums text-foreground">
                        <time dateTime={recordDate(record)}>Día {record.dia}</time>
                      </TableCell>
                      <TableCell className="text-right text-body-sm tabular-nums text-muted-foreground">{record.cantidad}</TableCell>
                      {config.conMinutos && <TableCell className="text-right text-body-sm tabular-nums text-muted-foreground">{record.minutos ?? 0}</TableCell>}
                      {config.tipos && (
                        <TableCell className="text-body-sm text-muted-foreground">
                          {tipoLabels(config, record.tipos).join(", ") || "Sin tipo"}
                        </TableCell>
                      )}
                    </TableRow>
                  </Fragment>
                )
              })}
            </TableBody>
          </Table>
          <TablePagination page={currentPage} pageSize={pageSize} total={records.length} onPageChange={setPage} label={`Paginación de ${config.plural}`} />
        </Card>
      )}
    </div>
  )
}
