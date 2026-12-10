"use client"

import { Card } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { Progress } from "@/components/ui/progress"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TabsContent } from "@/components/ui/tabs"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import {
  DIAS_SEMANA, NOMBRE_DIA, empleadosDelDia, turnosDeRuta,
  type CatalogoRutas, type EmpleadoRuta, type Ruta, type TurnoRuta,
} from "@/lib/reclutamiento/rutas"
import { cn } from "@/lib/utils"

/** Vistas de una ruta; las pestañas viven en la barra de RutasPage. */
export const VISTAS_RUTA = [
  { id: "ocupacion", label: "Ocupación" },
  { id: "dias", label: "Por día" },
  { id: "itinerario", label: "Itinerario" },
] as const

/**
 * Ocupación por turno, empleados por día e itinerario de una ruta: una pestaña cada uno, cada
 * pestaña una sola Card sin encabezado (el título lo da la pestaña), como el resto de las tablas.
 */
export function RutaDetalle({ ruta, empleados, catalogo, ultimoDia, onAbrirDia }: {
  ruta: Ruta
  empleados: EmpleadoRuta[]
  catalogo: CatalogoRutas
  onAbrirDia: (dia: number) => void
  /** Día abierto la última vez en esta ruta: su fila queda marcada. */
  ultimoDia?: number
}) {
  const turnos = turnosDeRuta(ruta, empleados, catalogo)
  const turnosItinerario = [...new Set(ruta.itinerario.flatMap(parada => Object.keys(parada.horarios)))]
    .sort((a, b) => a.localeCompare(b, "es", { numeric: true }))

  return (
    <>
      <TabsContent value="ocupacion" className="mt-0">
      {turnos.length === 0 ? <EmptyState ilustracion="camion">Nadie tiene asignada esta ruta.</EmptyState> : (
        <Card className="min-w-0 overflow-hidden">
          <Table>
            <caption className="sr-only">Ocupación de {ruta.nombre} por turno contra los asientos del camión</caption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className="w-28">Turno</TableHead>
                <TableHead scope="col">Ocupación</TableHead>
                <TableHead scope="col" className="w-32 text-right">Empleados</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {turnos.map(turno => <FilaTurno key={turno.turno} turno={turno} />)}
            </TableBody>
          </Table>
        </Card>
      )}
      </TabsContent>

      <TabsContent value="dias" className="mt-0">
      <Card className="min-w-0 overflow-hidden">
        <Table>
          <caption className="sr-only">Empleados de {ruta.nombre} por día, según los días que trabaja cada turno; elige un día para ver la lista</caption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Día</TableHead>
              <TableHead scope="col" className="w-32 text-right">Empleados</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {DIAS_SEMANA.map(dia => {
              const total = empleadosDelDia(empleados, dia, catalogo).length
              const abrir = total ? () => onAbrirDia(dia) : undefined
              return (
                <TableRow key={dia} data-state={dia === ultimoDia ? "selected" : undefined} onClick={abrir} tabIndex={abrir ? 0 : undefined} role={abrir ? "button" : undefined}
                  aria-label={abrir ? `Ver ${total} ${total === 1 ? "empleado" : "empleados"} del ${NOMBRE_DIA[dia].toLowerCase()}` : undefined}
                  onKeyDown={abrir ? event => {
                    if (event.key !== "Enter" && event.key !== " ") return
                    event.preventDefault()
                    abrir()
                  } : undefined}
                  className={cn(abrir && "focus-inset")}>
                  <TableCell className="text-label-sm text-foreground">{NOMBRE_DIA[dia]}</TableCell>
                  <TableCell className={cn("text-right", total ? "text-foreground" : "text-muted-foreground")}>{total || "-"}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </Card>
      </TabsContent>

      <TabsContent value="itinerario" className="mt-0">
      {ruta.itinerario.length === 0 ? <EmptyState>Esta ruta no tiene itinerario registrado.</EmptyState> : (
      <Card className="min-w-0 overflow-hidden">
          <Table>
            <caption className="sr-only">Itinerario oficial de {ruta.nombre}: paradas con la hora de cada turno</caption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className="w-12">#</TableHead>
                <TableHead scope="col">Parada</TableHead>
                {turnosItinerario.map(turno => (
                  <TableHead key={turno} scope="col" className="w-24 text-right">Turno {turno}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {ruta.itinerario.map(parada => (
                <TableRow key={parada.orden}>
                  <TableCell className="text-muted-foreground">{parada.orden}</TableCell>
                  <TableCell>
                    <span className="block text-label-sm text-foreground">{nombrePropio(parada.colonia)}</span>
                    <span className="block text-body-sm text-muted-foreground">{parada.referencia}</span>
                  </TableCell>
                  {turnosItinerario.map(turno => (
                    <TableCell key={turno} className="text-right">{parada.horarios[turno] ?? <span className="text-muted-foreground">-</span>}</TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
      </Card>
      )}
      </TabsContent>
    </>
  )
}

function FilaTurno({ turno }: { turno: TurnoRuta }) {
  const { empleados, capacidad } = turno
  const excede = capacidad !== null && empleados > capacidad
  const pct = capacidad ? Math.min((empleados / capacidad) * 100, 100) : 0

  return (
    <TableRow>
      <TableCell className="text-label-sm text-foreground">Turno {turno.turno}</TableCell>
      <TableCell>
        <Progress value={capacidad ? pct : 0} aria-label={`Turno ${turno.turno}: ${empleados}${capacidad !== null ? ` de ${capacidad}` : ""} empleados`} />
      </TableCell>
      <TableCell className={cn("text-right", excede ? "text-destructive" : "text-foreground")}>
        {capacidad !== null ? `${empleados} / ${capacidad}` : empleados}
      </TableCell>
    </TableRow>
  )
}
