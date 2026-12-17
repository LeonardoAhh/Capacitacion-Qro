"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { EmployeeCell } from "@/components/ui/employee-cell"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SkeletonList } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TabsToolbar } from "@/components/ui/tabs-toolbar"
import { formatFechaCorta, hoyISO, inicioSemana, sumarDias } from "@/lib/fechas"
import { etiquetaSemana, semanasConIngresos, turnoIngreso, usaTransporte, type EmpleadoIngreso } from "@/lib/reclutamiento/ingresos"
import { cargarIngresos } from "@/lib/reclutamiento/rutas-datos"
import type { CatalogoRutas } from "@/lib/reclutamiento/rutas"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { notify } from "@/lib/notify"
import { imagenesListas } from "@/lib/imagenes-listas"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { FormatosIngresoPrint, type FormatoIngreso } from "./formatos-ingreso-print"
import { recordado, recordar, useRecordado } from "@/lib/reclutamiento/memoria"

/** Apartado de Rutas con los ingresos de la semana (no es una ruta del catálogo). */
export const APARTADO_INGRESOS = "ingresos"

// shortcut: solo semanas con ingresos de los últimos 6 meses; ampliar si se necesita reimprimir algo más viejo.
const DIAS_HISTORIAL = 182

const clave = (e: EmpleadoIngreso) => e.numero ?? e.nombre

/**
 * Ingresos de la semana: quién entra, con su turno, ruta y parada, y los formatos impresos de
 * responsiva de credencial, entrega de contratos y entrega de locker (RG-REC-039). Las casillas dejan fuera de la impresión a
 * quien no se presentó.
 */
export function IngresosSemana({ catalogo }: { catalogo: CatalogoRutas }) {
  const hoy = hoyISO()
  const [lunes, setLunes] = useRecordado("ingresos.lunes", inicioSemana(hoy))
  const [empleados, setEmpleados] = useState<EmpleadoIngreso[] | null>(() => recordado("ingresos"))
  const [error, setError] = useState<string | null>(null)
  const [excluidos, setExcluidos] = useState<ReadonlySet<string>>(new Set())
  const [imprimiendo, setImprimiendo] = useState<FormatoIngreso | null>(null)
  const hojaRef = useRef<HTMLDivElement>(null)

  const cargar = useCallback(async () => {
    try {
      setEmpleados(recordar("ingresos", await cargarIngresos(sumarDias(hoy, -DIAS_HISTORIAL))))
      setError(null)
    } catch (err) {
      setError(describeSupabaseError(err, "No se pudieron cargar los ingresos"))
    }
  }, [hoy])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar solo cambia el estado después de un await; el análisis no lo distingue.
  useEffect(() => { void cargar() }, [cargar])

  // El formato se dibuja oculto, se imprime cuando carga el logo y se quita al cerrar el diálogo de impresión.
  useEffect(() => {
    if (!imprimiendo || !hojaRef.current) return
    let activo = true
    const terminar = () => setImprimiendo(null)
    void imagenesListas(hojaRef.current).then(() => {
      if (!activo) return
      window.addEventListener("afterprint", terminar, { once: true })
      window.print()
    })
    return () => {
      activo = false
      window.removeEventListener("afterprint", terminar)
    }
  }, [imprimiendo])

  const semanas = useMemo(() => semanasConIngresos(empleados ?? [], hoy), [empleados, hoy])
  const domingo = sumarDias(lunes, 6)
  const delaSemana = useMemo(
    () => (empleados ?? []).filter(e => e.fecha_ingreso >= lunes && e.fecha_ingreso <= domingo),
    [empleados, lunes, domingo],
  )
  // Para imprimir, por número de empleado como en rys.
  const elegidos = delaSemana.filter(e => !excluidos.has(clave(e)))
    .sort((a, b) => (a.numero ?? "").localeCompare(b.numero ?? "", undefined, { numeric: true }))
  const todos = delaSemana.length > 0 && elegidos.length === delaSemana.length

  const alternar = (e: EmpleadoIngreso) => setExcluidos(actual => {
    const siguiente = new Set(actual)
    if (!siguiente.delete(clave(e))) siguiente.add(clave(e))
    return siguiente
  })

  if (error) return <ErrorState fullScreen={false} title="No se pudieron cargar los ingresos" description={error} primaryAction={{ label: "Reintentar", onClick: () => void cargar() }} />
  if (!empleados) return <SkeletonList label="Cargando ingresos" />

  const imprimir = (formato: FormatoIngreso, etiqueta: string) => (
    <Button size="sm" variant="outline" disabled={elegidos.length === 0}
      onClick={() => {
        // Sin locker asignado, la hoja sale con el número en blanco para llenarlo a mano.
        const sinLocker = formato === "lockers" ? elegidos.filter(e => !e.locker).length : 0
        if (sinLocker) notify.warning(sinLocker === 1 ? "1 empleado sin locker" : `${sinLocker} empleados sin locker`, { description: "Su número sale en blanco; asígnalo en Lockers y Uniformes." })
        setImprimiendo(formato)
      }} aria-label={`Imprimir ${etiqueta} de ${elegidos.length} ${elegidos.length === 1 ? "empleado" : "empleados"}`}>
      <Printer aria-hidden="true" /><span className="hidden @3xl:inline">{etiqueta}</span>
    </Button>
  )

  return <>
    <TabsToolbar>
      <Select value={lunes} onValueChange={valor => { setLunes(valor); setExcluidos(new Set()) }}>
        <SelectTrigger size="sm" aria-label="Semana de ingreso" className="w-auto"><SelectValue /></SelectTrigger>
        <SelectContent>
          {semanas.map(s => <SelectItem key={s} value={s}>{etiquetaSemana(s)}</SelectItem>)}
        </SelectContent>
      </Select>
      {imprimir("credencial", "Responsiva")}
      {imprimir("contratos", "Contratos")}
      {imprimir("lockers", "Lockers")}
    </TabsToolbar>

    {delaSemana.length === 0 ? (
      <EmptyState ilustracion="credencial" title="Sin ingresos en esta semana" description="Elige otra semana o revisa la fecha de ingreso en Plantilla." />
    ) : (
      <Card className="min-w-0 overflow-hidden">
        <Table className="table-fixed">
          <caption className="sr-only">Ingresos de la {etiquetaSemana(lunes)}</caption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col" className="w-10">
                <Checkbox checked={todos} onCheckedChange={() => setExcluidos(todos ? new Set(delaSemana.map(clave)) : new Set())}
                  aria-label={todos ? "Quitar a todos de la impresión" : "Incluir a todos en la impresión"} />
              </TableHead>
              <TableHead scope="col">Empleado</TableHead>
              <TableHead scope="col" className="hidden w-28 sm:table-cell">Ingreso</TableHead>
              <TableHead scope="col" className="w-16 text-right">Turno</TableHead>
              <TableHead scope="col" className="hidden md:table-cell">Ruta</TableHead>
              <TableHead scope="col" className="hidden lg:table-cell">Parada</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {delaSemana.map(e => {
              const turno = turnoIngreso(e, catalogo)
              const transporte = usaTransporte(turno)
              const falta = (texto: string) => <span className="text-destructive">{texto}</span>
              const ruta = !transporte ? <span className="text-muted-foreground">No usa transporte</span> : e.ruta ?? falta("Sin ruta")
              const parada = !transporte ? <span className="text-muted-foreground">-</span> : e.parada ? nombrePropio(e.parada) : falta("Sin parada")
              return (
                <TableRow key={clave(e)} marca={JSON.stringify(e)}>
                  <TableCell>
                    <Checkbox checked={!excluidos.has(clave(e))} onCheckedChange={() => alternar(e)}
                      aria-label={`Incluir a ${nombrePropio(e.nombre)} en la impresión`} />
                  </TableCell>
                  <TableCell><EmployeeCell numero={e.numero} nombre={e.nombre} hidden={[{ text: e.puesto, from: "sm" }]} /></TableCell>
                  <TableCell className="hidden text-body-sm sm:table-cell">{formatFechaCorta(e.fecha_ingreso)}</TableCell>
                  <TableCell className="text-right">{turno || falta("-")}</TableCell>
                  <TableCell className="hidden truncate text-body-sm md:table-cell">{ruta}</TableCell>
                  <TableCell className="hidden truncate text-body-sm lg:table-cell">{parada}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </Card>
    )}

    {imprimiendo && <FormatosIngresoPrint ref={hojaRef} formato={imprimiendo} empleados={elegidos} semana={etiquetaSemana(lunes)} hoy={hoy} />}
  </>
}
