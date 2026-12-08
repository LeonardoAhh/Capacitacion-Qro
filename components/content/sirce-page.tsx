"use client"

import { CalendarDays, Download, Filter } from "lucide-react"
import { FrogMascotLazy } from "@/components/ui/ai-agent-mascot-lazy"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

const FILAS_MUESTRA = [
  { curp: "XXXX000000XXXXXX00", colaborador: "Colaborador de ejemplo", curso: "Curso impartido (clave STPS)", horas: "4 h", listo: true },
  { curp: "XXXX000000XXXXXX00", colaborador: "Colaborador de ejemplo", curso: "Curso impartido (clave STPS)", horas: "8 h", listo: true },
  { curp: "Sin capturar", colaborador: "Colaborador de ejemplo", curso: "Curso impartido (clave STPS)", horas: "2 h", listo: false },
] as const

export default function SircePage() {
  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="mx-auto max-w-2xl">
          <div className="flex items-start gap-3">
            <FrogMascotLazy state="idle" tamano="chica" showTag={false} followPointer className="mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-label-sm text-foreground">Plantillas SIRCE</span>
                <Badge variant="info" size="sm">Próximamente</Badge>
              </div>
              <p className="text-body-md text-foreground">
                Aquí vamos a armar automáticamente las plantillas de carga masiva para el portal SIRCE de la STPS usando las capacitaciones que ya registras en el sistema.
              </p>
              <p className="text-body-md text-muted-foreground">
                Solo elegirás el periodo, revisaré si a alguien le falta CURP o datos del curso, y descargarás el archivo listo para subir, sin volver a construir el Excel a mano.
              </p>
            </div>
          </div>
        </div>
      </Card>

      <div className="space-y-3" aria-label="Vista previa del flujo SIRCE">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" disabled>
              <CalendarDays className="size-4" aria-hidden="true" />
              Periodo
            </Button>
            <Button type="button" variant="outline" size="sm" disabled>
              <Filter className="size-4" aria-hidden="true" />
              Validación STPS
            </Button>
          </div>
          <Button type="button" size="sm" disabled>
            <Download className="size-4" aria-hidden="true" />
            Exportar plantilla
          </Button>
        </div>

        <Card className="overflow-hidden opacity-75">
          <Table className="table-fixed">
            <caption className="sr-only">Vista previa de columnas para exportación SIRCE</caption>
            <TableHeader className="bg-muted/50">
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-44 text-eyebrow uppercase">CURP</TableHead>
                <TableHead className="text-eyebrow uppercase">Colaborador</TableHead>
                <TableHead className="hidden w-64 text-eyebrow uppercase md:table-cell">Curso</TableHead>
                <TableHead className="hidden w-24 text-eyebrow uppercase sm:table-cell">Horas</TableHead>
                <TableHead className="w-36 text-eyebrow uppercase">Validación</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {FILAS_MUESTRA.map((fila, idx) => (
                <TableRow key={idx} className="hover:bg-transparent">
                  <TableCell className="truncate py-2 text-body-sm tabular-nums text-muted-foreground">
                    {fila.curp}
                  </TableCell>
                  <TableCell className="truncate py-2 text-body-sm text-foreground">
                    {fila.colaborador}
                  </TableCell>
                  <TableCell className="hidden truncate py-2 text-body-sm text-muted-foreground md:table-cell">
                    {fila.curso}
                  </TableCell>
                  <TableCell className="hidden py-2 text-body-sm tabular-nums text-muted-foreground sm:table-cell">
                    {fila.horas}
                  </TableCell>
                  <TableCell className="py-2">
                    {fila.listo ? (
                      <Badge variant="success" size="sm">Listo</Badge>
                    ) : (
                      <Badge variant="warning" size="sm">Falta CURP</Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </div>
    </div>
  )
}
