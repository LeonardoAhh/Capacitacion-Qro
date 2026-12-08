"use client"

import { BadgeAlert, BadgeCheck, CalendarDays, Download, ListChecks } from "lucide-react"
import { FrogMascotLazy } from "@/components/ui/ai-agent-mascot-lazy"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { FilterBar, type Filter, type FilterFieldDef } from "@/components/ui/filter-token-bar"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"


const FILAS_MUESTRA = [
  { curp: "XXXX000000XXXXXX00", colaborador: "Colaborador de ejemplo", curso: "Curso impartido (clave STPS)", horas: "4 h", listo: true },
  { curp: "XXXX000000XXXXXX00", colaborador: "Colaborador de ejemplo", curso: "Curso impartido (clave STPS)", horas: "8 h", listo: true },
  { curp: "Sin capturar", colaborador: "Colaborador de ejemplo", curso: "Curso impartido (clave STPS)", horas: "2 h", listo: false },
] as const

// Vista previa: los mismos filtros fijos que tendrá la página, deshabilitados.
const CAMPOS: FilterFieldDef[] = [
  { id: "periodo", label: "Periodo", icon: <CalendarDays aria-hidden="true" />, operators: [], options: [{ value: "mes", label: "Este mes" }] },
  { id: "validacion", label: "Validación STPS", icon: <ListChecks aria-hidden="true" />, operators: [], options: [{ value: "todos", label: "Todos" }] },
]
const FILTROS: Filter[] = [
  { id: "periodo", field: "periodo", operator: "is", values: ["mes"], locked: true },
  { id: "validacion", field: "validacion", operator: "is", values: ["todos"], locked: true },
]

/** Plantillas SIRCE (próximamente): qué hará la página y una vista previa de su tabla con datos de ejemplo. */
export default function SircePage() {
  return (
    <div className="space-y-4">
      <Card className="p-(--card-padding)">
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
        <div className="flex flex-wrap items-center gap-2">
          <FilterBar hideAdd disabled aria-label="Filtros de SIRCE" fields={CAMPOS} value={FILTROS} onChange={() => undefined} />
          <Button type="button" size="sm" className="ml-auto" disabled>
            <Download aria-hidden="true" />
            Exportar plantilla
          </Button>
        </div>

        <Card className="overflow-hidden opacity-75">
          <Table className="table-fixed">
            <caption className="sr-only">Vista previa de columnas para exportación SIRCE</caption>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col" className="w-44">CURP</TableHead>
                <TableHead scope="col">Colaborador</TableHead>
                <TableHead scope="col" className="hidden w-64 md:table-cell">Curso</TableHead>
                <TableHead scope="col" className="hidden w-24 sm:table-cell">Horas</TableHead>
                <TableHead scope="col" className="w-36">Validación</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {FILAS_MUESTRA.map((fila, idx) => (
                <TableRow key={idx} className="hover:bg-transparent">
                  <TableCell className="truncate text-body-sm tabular-nums text-muted-foreground">{fila.curp}</TableCell>
                  <TableCell className="truncate text-body-sm text-foreground">{fila.colaborador}</TableCell>
                  <TableCell className="hidden truncate text-body-sm text-muted-foreground md:table-cell">{fila.curso}</TableCell>
                  <TableCell className="hidden text-body-sm tabular-nums text-muted-foreground sm:table-cell">{fila.horas}</TableCell>
                  <TableCell>
                    {fila.listo
                      ? <Badge variant="success" size="sm" icon={BadgeCheck}>Listo</Badge>
                      : <Badge variant="warning" size="sm" icon={BadgeAlert}>Falta CURP</Badge>}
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
