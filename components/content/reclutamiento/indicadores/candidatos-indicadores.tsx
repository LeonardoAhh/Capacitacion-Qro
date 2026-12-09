"use client"

import { Card } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { SummaryStrip } from "@/components/ui/summary-strip"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatFechaCorta } from "@/lib/fechas"
import { META_PAUTA, META_PAUTA_RECLUTADOR, resumenPorReclutador, semanasPauta, type Candidato } from "@/lib/reclutamiento/candidatos"
import { formatMes } from "@/lib/reclutamiento/reporte-diario"
import type { Reclutador } from "@/lib/reclutamiento/reclutadores"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { cn } from "@/lib/utils"

const pct = (n: number, total: number) => total ? `${Math.round((n / total) * 100)}%` : "-"

/** Candidatos del mes (por fecha de entrevista) de cada reclutador y cómo terminaron, como el Resumen General de rys. */
export function CandidatosPorReclutador({ candidatos, reclutadores, mes, soloReclutador }: {
  candidatos: readonly Candidato[]
  reclutadores: readonly Reclutador[]
  mes: string
  soloReclutador: string | null
}) {
  const filas = resumenPorReclutador(candidatos, reclutadores, mes).filter(r => !soloReclutador || r.id === soloReclutador)
  if (filas.length === 0) return <EmptyState title={`Sin candidatos en ${formatMes(mes)}`} description="Cuenta los candidatos con entrevista en el mes de los reclutadores en métricas." />
  const suma = (campo: "total" | "contratados" | "no_asistio" | "citados") => filas.reduce((s, r) => s + r[campo], 0)
  const total = suma("total")

  return (
    <div className="space-y-4">
      <SummaryStrip items={[
        { label: "Candidatos", value: total, detail: "Con entrevista en el mes" },
        { label: "En proceso", value: suma("citados"), detail: `${pct(suma("citados"), total)} de los candidatos` },
        { label: "Contratados", value: suma("contratados"), detail: `${pct(suma("contratados"), total)} de los candidatos` },
        { label: "Asistencia", value: Math.round(((total - suma("no_asistio")) / total) * 100), detail: `% que llegó · ${suma("no_asistio")} no asistieron` },
      ]} />
      <Card className="min-w-0 overflow-hidden">
        <Table>
          <caption className="sr-only">Candidatos de {formatMes(mes)} por reclutador</caption>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead scope="col">Reclutador</TableHead>
              <TableHead scope="col" className="w-28 text-right">Candidatos</TableHead>
              <TableHead scope="col" className="hidden w-28 text-right sm:table-cell">En proceso</TableHead>
              <TableHead scope="col" className="w-28 text-right">Contratados</TableHead>
              <TableHead scope="col" className="hidden w-28 text-right md:table-cell">Rechazados</TableHead>
              <TableHead scope="col" className="hidden w-28 text-right md:table-cell">No asistió</TableHead>
              <TableHead scope="col" className="hidden w-28 text-right lg:table-cell">Asistencia</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filas.map(r => (
              <TableRow key={r.id}>
                <TableCell className="text-label-sm text-foreground">{nombrePropio(r.nombre)}</TableCell>
                <TableCell className="text-right tabular-nums">{r.total}</TableCell>
                <TableCell className="hidden text-right tabular-nums sm:table-cell">{r.citados}</TableCell>
                <TableCell className="text-right tabular-nums">{r.contratados} <span className="text-muted-foreground">· {pct(r.contratados, r.total)}</span></TableCell>
                <TableCell className="hidden text-right tabular-nums md:table-cell">{r.rechazados}</TableCell>
                <TableCell className="hidden text-right tabular-nums md:table-cell">{r.no_asistio}</TableCell>
                <TableCell className="hidden text-right tabular-nums lg:table-cell">{r.asistencia}%</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  )
}

/**
 * Pauta por semana (miércoles a martes) que empieza en el mes: candidatos de Pauta citados y cuántos
 * se contrataron contra la meta (14 en total; 7 con un reclutador elegido), como en rys.
 */
export function PautaSemanal({ candidatos, mes, soloReclutador, nombreReclutador }: {
  candidatos: readonly Candidato[]
  mes: string
  soloReclutador: string | null
  nombreReclutador: string | null
}) {
  const semanas = semanasPauta(candidatos, mes, soloReclutador)
  const meta = soloReclutador ? META_PAUTA_RECLUTADOR : META_PAUTA
  const citados = semanas.reduce((s, w) => s + w.candidatos, 0)
  const contratados = semanas.reduce((s, w) => s + w.contratados, 0)
  const enMeta = semanas.filter(w => w.contratados >= meta).length

  return (
    <div className="space-y-4">
      <SummaryStrip items={[
        { label: "Candidatos de Pauta", value: citados, detail: nombreReclutador ? `De ${nombrePropio(nombreReclutador)}` : "Citados en el mes" },
        { label: "Contratados", value: contratados, detail: `${pct(contratados, citados)} de los citados` },
        { label: "Meta semanal", value: meta, detail: soloReclutador ? "Contrataciones por reclutador" : "Contrataciones de Pauta" },
        { label: "Semanas en meta", value: enMeta, detail: `de ${semanas.length} del mes`,
          tone: semanas.length ? (enMeta === semanas.length ? "text-success" : "text-warning-deep") : undefined },
      ]} />
      <Card className="min-w-0 overflow-hidden">
        <Table>
          <caption className="sr-only">Pauta por semana de {formatMes(mes)}</caption>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead scope="col">Semana</TableHead>
              <TableHead scope="col" className="w-28 text-right">Candidatos</TableHead>
              <TableHead scope="col" className="w-28 text-right">Contratados</TableHead>
              <TableHead scope="col" className="w-32 text-right">Cumplimiento</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {semanas.map(w => (
              <TableRow key={w.inicio}>
                <TableCell>
                  <span className="block text-label-sm text-foreground">Semana {w.semana}</span>
                  <span className="block text-body-sm tabular-nums text-muted-foreground">{formatFechaCorta(w.inicio)} – {formatFechaCorta(w.fin)}</span>
                </TableCell>
                <TableCell className="text-right tabular-nums">{w.candidatos}</TableCell>
                <TableCell className="text-right tabular-nums">{w.contratados}</TableCell>
                <TableCell className={cn("text-right tabular-nums", w.contratados >= meta ? "text-success" : "text-warning-deep")}>{w.cumplimiento}%</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  )
}
