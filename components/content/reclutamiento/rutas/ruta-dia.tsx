"use client"

import { useMemo } from "react"
import { Card } from "@/components/ui/card"
import { EmployeeCell } from "@/components/ui/employee-cell"
import { useHeaderTrail } from "@/components/ui/header-trail"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TablePagination } from "@/components/ui/table-pagination"
import { useFilasQueCaben } from "@/lib/hooks/useFilasQueCaben"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import {
  NOMBRE_DIA, empleadosDelDia, turnoDe, viajesDelDia,
  type CatalogoRutas, type EmpleadoRuta, type Ruta,
} from "@/lib/reclutamiento/rutas"
import { cn } from "@/lib/utils"
import { useRecordado } from "@/lib/reclutamiento/memoria"

const PAGE_SIZE = 12

/** Empleados de una ruta que viajan un día, con la ocupación de cada camión. */
export function RutaDia({ ruta, dia, empleados, catalogo, onBack }: {
  ruta: Ruta
  dia: number
  empleados: EmpleadoRuta[]
  catalogo: CatalogoRutas
  onBack: () => void
}) {
  const delDia = useMemo(
    () => empleadosDelDia(empleados, dia, catalogo).sort((a, b) =>
      (a.area ?? "￿").localeCompare(b.area ?? "￿", "es") || a.nombre.localeCompare(b.nombre, "es")),
    [empleados, dia, catalogo],
  )
  const viajes = viajesDelDia(ruta, delDia, dia, catalogo)
  // Por ruta y día: otro día empieza en la primera página.
  const [page, setPage] = useRecordado(`ruta-dia.page:${ruta.id}:${dia}`, 1)
  const [tablaRef, pageSize] = useFilasQueCaben(PAGE_SIZE)
  const totalPages = Math.max(1, Math.ceil(delDia.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const visibles = delDia.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  useHeaderTrail(2, [{ label: NOMBRE_DIA[dia] }], onBack)

  return (
    <section aria-labelledby="ruta-dia-title" className="grid grid-cols-[minmax(0,1fr)] content-start gap-4">
      <h2 id="ruta-dia-title" className="sr-only">{ruta.nombre}, {NOMBRE_DIA[dia]}</h2>

      <Card className="min-w-0 overflow-hidden">
        <Table>
          <caption className="sr-only">Ocupación de cada camión el {NOMBRE_DIA[dia].toLowerCase()}</caption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Camión</TableHead>
              <TableHead scope="col">Turnos que viajan</TableHead>
              <TableHead scope="col" className="w-32 text-right">Ocupación</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {viajes.map(viaje => {
              const total = viaje.turnos.reduce((suma, t) => suma + t.empleados, 0)
              return (
                <TableRow key={viaje.camion}>
                  <TableCell className="text-label-sm text-foreground">Turno {viaje.camion}</TableCell>
                  <TableCell className="text-body-sm text-muted-foreground">
                    {viaje.turnos.map(t => `Turno ${t.turno}: ${t.empleados}`).join(" · ")}
                  </TableCell>
                  <TableCell className={cn("text-right", viaje.capacidad !== null && total > viaje.capacidad ? "text-destructive" : "text-foreground")}>
                    {viaje.capacidad !== null ? `${total} / ${viaje.capacidad}` : total}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </Card>

      <Card ref={tablaRef} className="min-w-0 overflow-hidden">
        <Table className="table-fixed">
          <caption className="sr-only">Empleados de {ruta.nombre} que viajan el {NOMBRE_DIA[dia].toLowerCase()}</caption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Empleado</TableHead>
              <TableHead scope="col" className="hidden md:table-cell">Área</TableHead>
              <TableHead scope="col" className="hidden sm:table-cell">Parada</TableHead>
              <TableHead scope="col" className="w-20 text-right">Turno</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibles.map(empleado => (
              <TableRow key={empleado.numero}>
                <TableCell>
                  <EmployeeCell numero={empleado.numero} nombre={empleado.nombre}
                    hidden={[{ text: empleado.parada, from: "sm" }, { text: empleado.area, from: "md" }]} />
                </TableCell>
                <TableCell className="hidden truncate text-body-sm text-muted-foreground md:table-cell">{nombrePropio(empleado.area) ?? "-"}</TableCell>
                <TableCell className="hidden truncate text-body-sm text-muted-foreground sm:table-cell">{nombrePropio(empleado.parada) ?? "-"}</TableCell>
                <TableCell className="text-right">{turnoDe(empleado, catalogo)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <TablePagination page={currentPage} pageSize={pageSize} total={delDia.length} onPageChange={setPage} label="Paginación de empleados del día" />
      </Card>
    </section>
  )
}
