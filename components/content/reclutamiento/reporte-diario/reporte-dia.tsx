"use client"

import { useParametrosReclutamiento } from "@/lib/reclutamiento/parametros"
import { useMemo, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { EmployeeCell } from "@/components/ui/employee-cell"
import { EmptyState } from "@/components/ui/empty-state"
import { useHeaderTrail } from "@/components/ui/header-trail"
import { formatDiaCompleto } from "@/components/ui/month-calendar"
import { SkeletonList } from "@/components/ui/skeleton"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useMediaQuery } from "@/lib/hooks/useMediaQuery"
import {
  areasDelDia, tonoArea,
  type AreaDelDia, type PlantillaDelReporte, type ReporteFila,
} from "@/lib/reclutamiento/reporte-diario"
import { categoriaPorCodigo } from "@/lib/constants/incidencias"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { cn } from "@/lib/utils"
import { useContextoAsistente } from "@/lib/asistente/contexto-pantalla"

/** Desde aquí caben dos tablas con sus cinco columnas de números sin cortar el nombre del área. */
const DOS_COLUMNAS_QUERY = "(min-width: 112rem)"

const COLUMNAS = [
  { label: "Área", className: "" },
  { label: "Autorizados", className: "hidden w-28 text-right md:table-cell" },
  { label: "Respaldo", className: "hidden w-24 text-right lg:table-cell" },
  { label: "Activos", className: "w-24 text-right" },
  { label: "Asistencia", className: "hidden w-28 text-right sm:table-cell" },
  // El badge más ancho ("12 · 100%") mide ~90 px: con el padding de celda no cabe en w-28.
  { label: "Incidencias", className: "w-32 text-right" },
]

/** Una fila de la tabla del día: el encabezado de un departamento (sin área) o un área. */
type FilaDia = { departamento: string | null; area?: AreaDelDia }

/**
 * Reparte las áreas (ya ordenadas por departamento) en tablas de `filas` filas, con una fila de
 * grupo al empezar cada departamento y al inicio de cada tabla que sigue uno. El grupo nunca queda
 * solo al final de una tabla.
 */
function enTablasDe(areas: AreaDelDia[], filas: number): FilaDia[][] {
  const tablas: FilaDia[][] = []
  let actual: FilaDia[] = []
  for (const area of areas) {
    const anterior = actual.at(-1)
    let conGrupo = !anterior || anterior.departamento !== area.departamento
    if (actual.length + (conGrupo ? 2 : 1) > filas && actual.length) {
      tablas.push(actual)
      actual = []
      conGrupo = true
    }
    if (conGrupo) actual.push({ departamento: area.departamento })
    actual.push({ departamento: area.departamento, area })
  }
  if (actual.length) tablas.push(actual)
  return tablas
}

/** Todas las áreas en `cuantas` tablas lo más parejas posible: la más corta queda con menos filas. */
function enTablas(areas: AreaDelDia[], cuantas: number): FilaDia[][] {
  const todas = enTablasDe(areas, Infinity)[0] ?? []
  let filas = Math.ceil(todas.length / cuantas)
  let tablas = enTablasDe(areas, filas)
  // Repetir el grupo al partir un departamento puede pedir una tabla de más: se agranda hasta caber.
  while (tablas.length > cuantas) tablas = enTablasDe(areas, ++filas)
  return tablas
}

/**
 * Detalle de un día: se une al breadcrumb del header (Reporte diario / Mes / Día) y muestra
 * las áreas de cp con su plantilla autorizada, todas en una hoja. Cada empleado del reporte
 * cuenta en el área que tiene en Plantilla. Clic en un área con incidencias abre sus empleados.
 */
export function ReporteDia({ mes, dia, filas, plantilla, errorPlantilla, diasConDatos, onCambiarDia, onBack }: {
  mes: string
  dia: string
  filas: ReporteFila[]
  /** null mientras carga. */
  plantilla: PlantillaDelReporte | null
  errorPlantilla: boolean
  /** Días del mes con registros, en orden, para ir al anterior o al siguiente. */
  diasConDatos: string[]
  onCambiarDia: (dia: string) => void
  onBack: () => void
}) {
  // Si la plantilla no carga, nadie tiene área (no se muestran) y se avisa arriba de la tabla.
  const areas = useMemo(
    () => areasDelDia(filas, dia, plantilla ?? { areas: [], areaPorEmpleado: new Map() }),
    [filas, dia, plantilla],
  )
  const [abierta, setAbierta] = useState<AreaDelDia | null>(null)
  // Umbrales de alerta por área: parametros_reclutamiento.
  const { parametros } = useParametrosReclutamiento()

  const indice = diasConDatos.indexOf(dia)
  const anterior = indice > 0 ? diasConDatos[indice - 1] : null
  const siguiente = indice >= 0 && indice < diasConDatos.length - 1 ? diasConDatos[indice + 1] : null
  const titulo = formatDiaCompleto(`${mes}-${dia}`)
  const incidencias = areas.reduce((total, area) => total + area.conIncidencia.length, 0)

  useHeaderTrail(2, [{ label: titulo }], onBack)
  useContextoAsistente("reporte-dia", { "Día abierto": titulo, "Área abierta": abierta?.area })

  // Sin paginación: en pantallas anchas, dos tablas lado a lado repartidas parejo.
  const dosColumnas = useMediaQuery(DOS_COLUMNAS_QUERY)
  const columnas = useMemo(() => enTablas(areas, dosColumnas ? 2 : 1), [areas, dosColumnas])
  const filasMax = Math.max(0, ...columnas.map(tabla => tabla.length))

  return (
    <section aria-labelledby="reporte-dia-title" className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3">
      <h2 id="reporte-dia-title" className="sr-only">{titulo}</h2>

      <div className="flex items-center justify-between gap-2">
        <p className="text-body-sm text-muted-foreground">
          {incidencias === 1 ? "1 incidencia" : `${incidencias} incidencias`} en {areas.filter(area => area.activos).length} áreas
        </p>
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Día anterior" disabled={!anterior} onClick={() => anterior && onCambiarDia(anterior)}>
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Día siguiente" disabled={!siguiente} onClick={() => siguiente && onCambiarDia(siguiente)}>
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
      </div>

      {errorPlantilla && (
        <EmptyState size="sm" title="No se pudo cargar la plantilla autorizada." description="Las áreas se muestran sin autorizados." />
      )}

      {!plantilla && !errorPlantilla ? (
        <SkeletonList label="Cargando plantilla autorizada" />
      ) : (
      <Card className="min-w-0 overflow-hidden">
        <div className={cn("grid", dosColumnas && "grid-cols-2")}>
        {columnas.map((filasTabla, indiceColumna) => (
        <Table key={indiceColumna} className={cn("table-fixed", indiceColumna > 0 && "border-l border-border")}>
          <caption className="sr-only">
            Asistencia por área del {titulo}{columnas.length > 1 && `, parte ${indiceColumna + 1} de ${columnas.length}`}; elige un área con incidencias para ver a sus empleados
          </caption>
          <TableHeader>
            <TableRow>
              {COLUMNAS.map(({ label, className }) => <TableHead key={label} scope="col" className={className}>{label}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filasTabla.map(({ departamento, area }) => {
              // Fila de grupo: repite las celdas con sus clases (un colSpan fijo deja columnas fantasma
              // cuando el breakpoint oculta algunas); el nombre se desborda sobre las demás.
              if (!area) return (
                <TableRow key={`grupo|${departamento}`} className="bg-muted/30 hover:bg-row-hover">
                  {COLUMNAS.map(({ label, className }, i) => (
                    <TableCell key={label} className={cn(className, "py-2", i === 0 && "overflow-visible whitespace-nowrap text-eyebrow uppercase text-muted-foreground")}>
                      {i === 0 ? nombrePropio(departamento) || "Sin departamento" : null}
                    </TableCell>
                  ))}
                </TableRow>
              )
              const conIncidencia = area.conIncidencia.length
              const pct = area.activos ? (conIncidencia / area.activos) * 100 : 0
              return (
                <TableRow
                  key={`${area.departamento}|${area.area}`}
                  tabIndex={conIncidencia ? 0 : undefined}
                  role={conIncidencia ? "button" : undefined}
                  aria-label={conIncidencia ? `Ver ${conIncidencia} incidencias de ${nombrePropio(area.area)}` : undefined}
                  onClick={conIncidencia ? () => setAbierta(area) : undefined}
                  onKeyDown={conIncidencia ? (event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault()
                      setAbierta(area)
                    }
                  } : undefined}
                  className={cn(conIncidencia && "focus-inset")}
                >
                  <TableCell>
                    {/* Completo: si no cabe baja a una segunda línea en lugar de cortarse. */}
                    <span className="block text-pretty break-words text-label-sm text-foreground">{nombrePropio(area.area)}</span>
                  </TableCell>
                  <TableCell className="hidden text-right md:table-cell">{area.autorizados || "-"}</TableCell>
                  <TableCell className="hidden text-right lg:table-cell">{area.respaldo || null}</TableCell>
                  <TableCell className="text-right">{area.activos}</TableCell>
                  <TableCell className="hidden text-right sm:table-cell">{area.activos - conIncidencia}</TableCell>
                  <TableCell className="text-right">
                    {conIncidencia
                      ? <Badge variant={parametros ? tonoArea(pct, parametros) : "outline"} size="sm">{conIncidencia} · {pct.toFixed(0)}%</Badge>
                      : <span className="text-muted-foreground">-</span>}
                  </TableCell>
                </TableRow>
              )
            })}
            {/* La tabla más corta se completa con filas vacías para que las dos terminen parejas. */}
            {Array.from({ length: filasMax - filasTabla.length }, (_, i) => (
              <TableRow key={`relleno|${i}`} aria-hidden="true" className="hover:bg-transparent">
                {COLUMNAS.map(({ label, className }) => (
                  <TableCell key={label} className={className}><span className="block text-label-sm">&nbsp;</span></TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        ))}
        </div>
      </Card>
      )}

      <ResponsiveShell
        open={abierta !== null}
        onClose={() => setAbierta(null)}
        size="lg"
        title={abierta ? nombrePropio(abierta.area) : "Incidencias del área"}
        description={titulo}
      >
        <ModalHeader
          title={abierta ? nombrePropio(abierta.area) : ""}
          subtitle={titulo}
          onClose={() => setAbierta(null)}
        />
        {/* La tabla va directo en el modal, de borde a borde: el modal ya es la superficie (una sombra por pila). */}
        <ModalBody flush={Boolean(abierta?.conIncidencia.length)}>
          {abierta && (abierta.conIncidencia.length ? (
              <Table className="table-fixed">
                <caption className="sr-only">Empleados con incidencia</caption>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Empleado</TableHead>
                    <TableHead scope="col" className="hidden sm:table-cell">Puesto</TableHead>
                    <TableHead scope="col" className="hidden w-24 md:table-cell">Turno</TableHead>
                    <TableHead scope="col" className="w-40 text-right">Incidencia</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {abierta.conIncidencia.map(fila => (
                    <TableRow key={fila.numero_empleado}>
                      <TableCell>
                        <EmployeeCell
                          numero={fila.numero_empleado}
                          nombre={fila.nombre}
                          hidden={[{ text: fila.puesto, from: "sm" }, { text: fila.turno, from: "md" }]}
                        />
                      </TableCell>
                      <TableCell className="hidden truncate text-body-sm text-muted-foreground sm:table-cell">
                        {nombrePropio(fila.puesto) || "-"}
                      </TableCell>
                      <TableCell className="hidden text-body-sm text-muted-foreground md:table-cell">
                        {fila.turno || "-"}
                      </TableCell>
                      <TableCell className="text-right">
                        {(() => {
                          // Mismo catálogo y color que Incidencias en Plantilla.
                          const categoria = categoriaPorCodigo(fila.codigo)
                          return <span className={cn("text-label-sm", categoria?.color ?? "text-muted-foreground")}>{categoria?.shortLabel ?? fila.codigo}</span>
                        })()}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
          ) : (
            <EmptyState title="Sin incidencias en esta área." />
          ))}
        </ModalBody>
        <ModalFooter onCancel={() => setAbierta(null)} cancelLabel="Cerrar" />
      </ResponsiveShell>
    </section>
  )
}
