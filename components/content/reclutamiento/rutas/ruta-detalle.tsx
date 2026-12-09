"use client"

import { Card, CardContent } from "@/components/ui/card"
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
export function RutaDetalle({ ruta, empleados, catalogo, onAbrirDia }: {
  ruta: Ruta
  empleados: EmpleadoRuta[]
  catalogo: CatalogoRutas
  onAbrirDia: (dia: number) => void
}) {
  const turnos = turnosDeRuta(ruta, empleados, catalogo)
  const turnosItinerario = [...new Set(ruta.itinerario.flatMap(parada => Object.keys(parada.horarios)))]
    .sort((a, b) => a.localeCompare(b, "es", { numeric: true }))

  return (
    <>
      <TabsContent value="ocupacion" className="mt-0">
      <Card>
        <CardContent className="space-y-4 pt-(--card-padding)">
          {turnos.length === 0
            ? <EmptyState>Nadie tiene asignada esta ruta.</EmptyState>
            : <ul className="space-y-3">{turnos.map(turno => <FilaTurno key={turno.turno} turno={turno} />)}</ul>}
        </CardContent>
      </Card>
      </TabsContent>

      <TabsContent value="dias" className="mt-0">
      <Card className="min-w-0 overflow-hidden">
        <Table>
          <caption className="sr-only">Empleados de {ruta.nombre} por día, según los días que trabaja cada turno; elige un día para ver la lista</caption>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead scope="col">Día</TableHead>
              <TableHead scope="col" className="w-32 text-right">Empleados</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {DIAS_SEMANA.map(dia => {
              const total = empleadosDelDia(empleados, dia, catalogo).length
              const abrir = total ? () => onAbrirDia(dia) : undefined
              return (
                <TableRow key={dia} onClick={abrir} tabIndex={abrir ? 0 : undefined} role={abrir ? "button" : undefined}
                  aria-label={abrir ? `Ver ${total} ${total === 1 ? "empleado" : "empleados"} del ${NOMBRE_DIA[dia].toLowerCase()}` : undefined}
                  onKeyDown={abrir ? event => {
                    if (event.key !== "Enter" && event.key !== " ") return
                    event.preventDefault()
                    abrir()
                  } : undefined}
                  className={cn(abrir && "focus-inset")}>
                  <TableCell className="text-label-sm text-foreground">{NOMBRE_DIA[dia]}</TableCell>
                  <TableCell className={cn("text-right tabular-nums", total ? "text-foreground" : "text-muted-foreground")}>{total || "-"}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </Card>
      </TabsContent>

      <TabsContent value="itinerario" className="mt-0">
      <Card className="min-w-0 overflow-hidden">
        {ruta.itinerario.length === 0 ? (
          <CardContent className="pt-(--card-padding)"><EmptyState>Esta ruta no tiene itinerario registrado.</EmptyState></CardContent>
        ) : (
          <Table>
            <caption className="sr-only">Itinerario oficial de {ruta.nombre}: paradas con la hora de cada turno</caption>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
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
                  <TableCell className="tabular-nums text-muted-foreground">{parada.orden}</TableCell>
                  <TableCell>
                    <span className="block text-label-sm text-foreground">{nombrePropio(parada.colonia)}</span>
                    <span className="block text-body-sm text-muted-foreground">{parada.referencia}</span>
                  </TableCell>
                  {turnosItinerario.map(turno => (
                    <TableCell key={turno} className="text-right tabular-nums">{parada.horarios[turno] ?? <span className="text-muted-foreground">-</span>}</TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
      </TabsContent>
    </>
  )
}

function FilaTurno({ turno }: { turno: TurnoRuta }) {
  const { empleados, capacidad } = turno
  const excede = capacidad !== null && empleados > capacidad
  const pct = capacidad ? Math.min((empleados / capacidad) * 100, 100) : 0

  return (
    <li className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-3">
      <span className="text-label-sm text-foreground">Turno {turno.turno}</span>
      <Progress value={capacidad ? pct : 0} aria-label={`Turno ${turno.turno}: ${empleados}${capacidad !== null ? ` de ${capacidad}` : ""} empleados`} />
      <span className={cn("text-right tabular-nums", excede ? "text-destructive" : "text-foreground")}>
        {capacidad !== null ? `${empleados} / ${capacidad}` : empleados}
      </span>
    </li>
  )
}
