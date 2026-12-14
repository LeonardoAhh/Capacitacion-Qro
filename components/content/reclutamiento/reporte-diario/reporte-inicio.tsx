"use client"

import { useState } from "react"
import Link from "next/link"
import { Archive, ChartNoAxesCombined, FileJson, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { SectionNavLayout, type SectionNavItem } from "@/components/ui/section-nav-layout"
import { SkeletonList } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TablePagination } from "@/components/ui/table-pagination"
import { TabsBar, TabsToolbar, TabsToolbarProvider } from "@/components/ui/tabs-toolbar"
import { Pista } from "@/components/ui/tooltip"
import { JsonImportError, JsonPasteStep } from "@/components/content/plantilla/json-import-step"
import { formatMes, leerReporte, type ReporteFila, type ReporteResumen } from "@/lib/reclutamiento/reporte-diario"
import { RECRUITMENT_REPORT_COMPARISON_PATH } from "@/lib/workspace-paths"
import { useFilasQueCaben } from "@/lib/hooks/useFilasQueCaben"
import { useRecordado } from "@/lib/reclutamiento/memoria"
import { useMediaQuery } from "@/lib/hooks/useMediaQuery"
import { cn } from "@/lib/utils"

const ERRORES_VISIBLES = 8
const PAGE_SIZE = 10
/** Igual al breakpoint `lg`: desde aquí la lista de meses va en dos tablas. */
const DOS_COLUMNAS_QUERY = "(min-width: 64rem)"

type Apartado = "guardados" | "cargar"

const APARTADOS: readonly SectionNavItem<Apartado>[] = [
  { id: "cargar", label: "Cargar reporte", icon: FileJson },
  { id: "guardados", label: "Reportes guardados", icon: Archive },
]

export function ReporteInicio({ resumenes, ultimo, errorLista, puedeEditar, onReintentar, onCargar, onAbrir, onBorrar }: {
  resumenes: ReporteResumen[] | null
  errorLista: boolean
  puedeEditar: boolean
  onReintentar: () => void
  onCargar: (filas: ReporteFila[]) => void
  onAbrir: (mes: string) => void
  /** Mes abierto la última vez: su fila queda marcada. */
  ultimo?: string
  onBorrar: (resumen: ReporteResumen) => void
}) {
  const [json, setJson] = useState("")
  const [errores, setErrores] = useState<string[]>([])
  const [pagina, setPagina] = useState(1)
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null)
  const [apartado, setApartado] = useRecordado<Apartado>("reporte.apartado", "guardados")
  const [tablaRef, filasPorTabla] = useFilasQueCaben(PAGE_SIZE)
  // Desde lg, dos tablas lado a lado: cada página trae el doble de meses.
  const dosColumnas = useMediaQuery(DOS_COLUMNAS_QUERY)
  const pageSize = filasPorTabla * (dosColumnas ? 2 : 1)
  const totalPaginas = Math.max(1, Math.ceil((resumenes?.length ?? 0) / pageSize))
  const paginaActual = Math.min(pagina, totalPaginas)
  const visibles = (resumenes ?? []).slice((paginaActual - 1) * pageSize, paginaActual * pageSize)
  // Parejas: la izquierda lleva la mitad redondeada hacia arriba.
  const mitad = Math.ceil(visibles.length / 2)
  const columnas = dosColumnas && visibles.length > 1 ? [visibles.slice(0, mitad), visibles.slice(mitad)] : [visibles]

  function validar() {
    let lista: unknown
    try {
      lista = JSON.parse(json)
    } catch {
      setErrores(["El texto no es JSON válido. Copia el contenido completo del reporte."])
      return
    }
    if (!Array.isArray(lista)) {
      setErrores(["El JSON debe ser una lista de registros."])
      return
    }
    const { filas, errores: encontrados } = leerReporte(lista, { rechazarDuplicados: true })
    if (!encontrados.length && !filas.length) encontrados.push("El reporte no tiene registros.")
    setErrores(encontrados)
    if (!encontrados.length) onCargar(filas)
  }

  // Como las cargas JSON de Plantilla: el paso de carga es un apartado de la navegación interna,
  // directo sobre la bandeja (sin tarjeta); los reportes guardados, la tabla del otro apartado.
  const apartados = puedeEditar ? APARTADOS : APARTADOS.filter(item => item.id === "guardados")
  const apartadoActual: Apartado = puedeEditar ? apartado : "guardados"
  const hayComparacion = apartadoActual === "guardados" && resumenes !== null && resumenes.length >= 2
  return (
    <TabsToolbarProvider value={toolbar}>
      <SectionNavLayout label="Apartados del reporte diario" items={apartados} value={apartadoActual} onValueChange={setApartado} showNav={puedeEditar}>
        {/* La barra solo existe con su acción: vacía dejaría un renglón en blanco arriba. */}
        {hayComparacion && <TabsBar slotRef={setToolbar} />}
        {hayComparacion && (
          <TabsToolbar>
            <Button asChild variant="outline" size="sm">
              <Link href={RECRUITMENT_REPORT_COMPARISON_PATH}>
                <ChartNoAxesCombined aria-hidden="true" />Comparar meses
              </Link>
            </Button>
          </TabsToolbar>
        )}

        {apartadoActual === "cargar" ? (
          <JsonPasteStep
            value={json}
            placeholder='[{ "mes": "2026-11", "numero_empleado": "1234", "nombre": "…", "departamento": "…", "area": "…", "turno": "…", "01": "A" }]'
            hasError={errores.length > 0}
            errorSlot={errores.length > 0 && (
              <JsonImportError title={errores.length === 1 ? "Hay 1 problema en el reporte" : `Hay ${errores.length} problemas en el reporte`}>
                <ul className="list-disc space-y-0.5 pl-4 text-body-sm">
                  {errores.slice(0, ERRORES_VISIBLES).map(error => <li key={error}>{error}</li>)}
                  {errores.length > ERRORES_VISIBLES && <li>y {errores.length - ERRORES_VISIBLES} más</li>}
                </ul>
              </JsonImportError>
            )}
            onChange={value => { setJson(value); if (errores.length) setErrores([]) }}
            onClear={() => { setJson(""); setErrores([]) }}
            onValidate={validar}
          />
        ) : errorLista ? (
          <ErrorState fullScreen={false} title="No se pudieron cargar los reportes" description="Revisa tu conexión."
            primaryAction={{ label: "Reintentar", onClick: onReintentar }} />
        ) : !resumenes ? (
          <SkeletonList label="Cargando reportes" />
        ) : !resumenes.length ? (
          <EmptyState ilustracion="carpeta"
            title="Sin reportes guardados"
            description={puedeEditar ? "Pega el reporte de un mes y guárdalo para verlo aquí." : "Aún no hay reportes guardados."}
            action={puedeEditar ? <Button type="button" size="sm" onClick={() => setApartado("cargar")}>Cargar reporte</Button> : undefined} />
        ) : (
          <Card ref={tablaRef} className="min-w-0 overflow-hidden">
        <div className={cn("grid", columnas.length > 1 && "grid-cols-2")}>
        {columnas.map((filasTabla, indiceColumna) => (
        <Table key={indiceColumna} className={cn(indiceColumna > 0 && "border-l border-border")}>
          <caption className="sr-only">
            Reportes guardados{columnas.length > 1 && `, parte ${indiceColumna + 1} de 2`}; elige un mes para abrirlo
          </caption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Reporte guardado</TableHead>
              <TableHead scope="col" className="hidden text-right sm:table-cell">Incidencias</TableHead>
              <TableHead scope="col" className="w-28 text-right">Ausentismo</TableHead>
              {puedeEditar && <TableHead scope="col" className="w-14 px-1"><span className="sr-only">Acciones</span></TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filasTabla.map(resumen => {
              const abrir = () => onAbrir(resumen.mes)
              return (
                <TableRow key={resumen.id} marca={JSON.stringify(resumen)} data-state={resumen.mes === ultimo ? "selected" : undefined} onClick={abrir} tabIndex={0} role="button" className="focus-inset"
                  aria-label={`Abrir reporte de ${formatMes(resumen.mes)}`}
                  onKeyDown={event => {
                    if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return
                    event.preventDefault()
                    abrir()
                  }}>
                  <TableCell className="text-label-sm text-foreground">{formatMes(resumen.mes)}</TableCell>
                  <TableCell className="hidden text-right sm:table-cell">{resumen.total_incidencias}</TableCell>
                  <TableCell className="text-right">{resumen.pct_ausentismo.toFixed(2)}%</TableCell>
                  {puedeEditar && (
                    <TableCell className="px-1 py-0 text-center" onClick={event => event.stopPropagation()}>
                      <Pista texto={`Eliminar reporte de ${formatMes(resumen.mes)}`}>
                        <Button type="button" variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-destructive"
                          aria-label={`Eliminar reporte de ${formatMes(resumen.mes)}`} onClick={() => onBorrar(resumen)}>
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </Pista>
                    </TableCell>
                  )}
                </TableRow>
              )
            })}
            {/* Con un número impar de meses, la derecha se completa con una fila vacía. */}
            {Array.from({ length: columnas[0].length - filasTabla.length }, (_, i) => (
              <TableRow key={`relleno|${i}`} aria-hidden="true" className="hover:bg-transparent">
                <TableCell className="text-label-sm">&nbsp;</TableCell>
                <TableCell className="hidden sm:table-cell" />
                <TableCell />
                {puedeEditar && <TableCell className="px-1 py-0"><span className="block size-8" /></TableCell>}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        ))}
        </div>
            <TablePagination page={paginaActual} pageSize={pageSize} total={resumenes.length} onPageChange={setPagina} label="Paginación de reportes guardados" />
          </Card>
        )}
      </SectionNavLayout>
    </TabsToolbarProvider>
  )
}
