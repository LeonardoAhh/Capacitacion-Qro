"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Minus, TrendingDown, TrendingUp } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { SkeletonList } from "@/components/ui/skeleton"
import { SummaryStrip } from "@/components/ui/summary-strip"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { listarReportes } from "@/lib/reclutamiento/reporte-diario-datos"
import { formatMes, META_AUSENTISMO, tonoAusentismo, trimestres, type ReporteResumen } from "@/lib/reclutamiento/reporte-diario"

// Tokens de estado de design.md: el ámbar se lee en --warning-deep.
const TEXTO_AUSENTISMO = { success: "text-success", warning: "text-warning-deep", destructive: "text-destructive" } as const
const NOMBRE_TRIMESTRE = ["Ene a Mar", "Abr a Jun", "Jul a Sep", "Oct a Dic"]

function Tendencia({ diferencia }: { diferencia: number }) {
  if (diferencia === 0) return <span className="inline-flex items-center gap-1 text-muted-foreground"><Minus aria-hidden="true" className="size-4" /><span className="sr-only">Sin cambio</span></span>
  const sube = diferencia > 0
  const Icono = sube ? TrendingUp : TrendingDown
  return (
    <span className={`inline-flex items-center gap-1 tabular-nums ${sube ? "text-destructive" : "text-success"}`}>
      <Icono aria-hidden="true" className="size-4" />
      <span className="sr-only">{sube ? "Subió" : "Bajó"}</span>{Math.abs(diferencia)}
    </span>
  )
}

/** Comparativa de los meses guardados: ausentismo por trimestre y detalle mensual. */
export function ReporteComparativa() {
  const [resumenes, setResumenes] = useState<ReporteResumen[] | null>(null)
  const [error, setError] = useState(false)

  const cargar = useCallback(async () => {
    try {
      setResumenes(await listarReportes())
      setError(false)
    } catch (err) {
      console.error("No se pudieron cargar los reportes diarios:", err)
      setError(true)
    }
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar solo cambia el estado después de un await; el análisis no lo distingue.
  useEffect(() => { void cargar() }, [cargar])

  const porTrimestre = useMemo(() => trimestres(resumenes ?? []).slice(0, 4), [resumenes])
  // listarReportes viene del más reciente al más antiguo: el anterior de cada mes es el siguiente en la lista.
  const meses = resumenes ?? []

  return (
    <section aria-labelledby="comparativa-title" className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4">
      <h2 id="comparativa-title" className="sr-only">Comparativa</h2>
      <p className="text-body-sm tabular-nums text-muted-foreground">Meta de ausentismo: {META_AUSENTISMO}%</p>

      {error ? (
        <EmptyState title="No se pudieron cargar los reportes" description="Revisa tu conexión."
          action={<Button type="button" variant="outline" size="sm" onClick={() => void cargar()}>Reintentar</Button>} />
      ) : !resumenes ? (
        <SkeletonList label="Cargando comparativa" />
      ) : resumenes.length < 2 ? (
        <EmptyState title="Faltan reportes para comparar" description="Guarda al menos dos meses." />
      ) : <>
        <SummaryStrip items={porTrimestre.map(t => ({
          label: `T${t.trimestre} ${t.anio}`,
          value: t.pctAusentismo,
          detail: `${NOMBRE_TRIMESTRE[t.trimestre - 1]} · % de ausentismo`,
          tone: TEXTO_AUSENTISMO[tonoAusentismo(t.pctAusentismo)],
        }))} />

        <Card className="min-w-0 overflow-hidden">
          <Table>
            <caption className="sr-only">Detalle mensual de asistencia</caption>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col">Mes</TableHead>
                <TableHead scope="col" className="hidden text-right md:table-cell">Empleados</TableHead>
                <TableHead scope="col" className="hidden text-right lg:table-cell">Días disponibles</TableHead>
                <TableHead scope="col" className="hidden text-right sm:table-cell">Ausentismo</TableHead>
                <TableHead scope="col" className="text-right">% ausentismo</TableHead>
                <TableHead scope="col" className="text-right">Incidencias</TableHead>
                <TableHead scope="col" className="w-28 text-right">Tendencia</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {meses.map((resumen, index) => {
                const anterior = meses[index + 1]
                return (
                  <TableRow key={resumen.id}>
                    <TableCell className="py-2 text-label-sm text-foreground">{formatMes(resumen.mes)}</TableCell>
                    <TableCell className="hidden py-2 text-right tabular-nums md:table-cell">{resumen.total_empleados}</TableCell>
                    <TableCell className="hidden py-2 text-right tabular-nums lg:table-cell">{resumen.dias_disponibles}</TableCell>
                    <TableCell className="hidden py-2 text-right tabular-nums sm:table-cell">{resumen.total_ausentismo}</TableCell>
                    <TableCell className="py-2 text-right">
                      <Badge variant={tonoAusentismo(resumen.pct_ausentismo)} size="sm" className="tabular-nums">{resumen.pct_ausentismo.toFixed(2)}%</Badge>
                    </TableCell>
                    <TableCell className="py-2 text-right tabular-nums">{resumen.total_incidencias}</TableCell>
                    <TableCell className="py-2 text-right">
                      {anterior ? <Tendencia diferencia={resumen.total_incidencias - anterior.total_incidencias} /> : <span className="text-muted-foreground">-</span>}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </Card>
      </>}
    </section>
  )
}
