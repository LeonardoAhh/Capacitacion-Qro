"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { Spinner } from "@/components/ui/spinner"
import { useState, useCallback, useRef } from "react"
import {
  BadgeAlert,
  Search,
  FileText,
  Printer,
  RefreshCw,
  User,
  ChevronRight,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { HeaderSearch } from "@/components/ui/header-search"
import { TabsToolbar } from "@/components/ui/tabs-toolbar"
import { Badge } from "@/components/ui/badge"
import {
  useGeneradorExamen,
  transicionesDesde,
  extraerCategoria,
} from "@/lib/hooks/useGeneradorExamen"
import ExamenPrintFormat from "./examen-print-format"
import type { EmpleadoBusqueda } from "@/lib/hooks/useGeneradorExamen"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { cn } from "@/lib/utils"
import { Pista } from "@/components/ui/tooltip"
import { SECTION_TITLE } from "@/components/ui/section-title"

export default function GeneradorExamenContent() {
  const {
    reglas,
    resultados,
    buscando,
    generando,
    examen,
    error,
    buscarEmpleado,
    generarExamen,
    limpiarExamen,
  } = useGeneradorExamen()

  const [searchTerm, setSearchTerm] = useState("")
  const [hasSearched, setHasSearched] = useState(false)
  const [empleadoSeleccionado, setEmpleadoSeleccionado] =
    useState<EmpleadoBusqueda | null>(null)
  const [transicionSeleccionada, setTransicionSeleccionada] = useState<
    string | null
  >(null)

  const printRef = useRef<HTMLDivElement>(null)

  const handleSearch = useCallback((term: string) => {
    if (!term.trim()) return
    setHasSearched(true)
    buscarEmpleado(term)
  }, [buscarEmpleado])

  const handleSeleccionarEmpleado = (emp: EmpleadoBusqueda) => {
    setEmpleadoSeleccionado(emp)
    // Auto-detectar la transición según la categoría del puesto
    const cat = extraerCategoria(emp.puesto)
    const transiciones = transicionesDesde(reglas, emp.departamento)
    if (cat && transiciones.length > 0) {
      // Seleccionar la transición que corresponde a la categoría actual
      const match = transiciones.find((t) => t.categoriaActual === cat)
      setTransicionSeleccionada(
        match
          ? `${match.categoriaActual}_${match.categoriaDestino}`
          : `${transiciones[0].categoriaActual}_${transiciones[0].categoriaDestino}`
      )
    } else if (transiciones.length > 0) {
      setTransicionSeleccionada(
        `${transiciones[0].categoriaActual}_${transiciones[0].categoriaDestino}`
      )
    }
  }

  const handleGenerar = async () => {
    if (!empleadoSeleccionado || !transicionSeleccionada) return
    await generarExamen(
      empleadoSeleccionado,
      transicionSeleccionada as "D_C" | "C_B" | "B_A"
    )
  }

  const handleImprimir = () => {
    window.print()
  }

  const handleNuevoExamen = () => {
    limpiarExamen()
    setEmpleadoSeleccionado(null)
    setTransicionSeleccionada(null)
    setSearchTerm("")
    setHasSearched(false)
  }

  const transiciones = empleadoSeleccionado
    ? transicionesDesde(reglas, empleadoSeleccionado.departamento)
    : []

  // ── Si ya existe el examen, mostrar vista de impresión ──────────────────
  if (examen) {
    return (
      <>
        {/* Controles (se ocultan al imprimir) */}
        <div className="no-print pb-4 flex flex-col sm:flex-row items-start sm:items-center gap-3">
          <div>
            <p className="text-label-sm text-foreground">{nombrePropio(examen.empleado.nombre)}</p>
            <p className="text-body-md text-muted-foreground">
              {nombrePropio(examen.empleado.departamento)} · Categoría {examen.transicion.etiqueta} ·{" "}
              {examen.preguntas.length} preguntas
            </p>
          </div>
          <div className="flex gap-2 sm:ml-auto">
            <Pista texto={"Nuevo examen"}><Button variant="outline" className="gap-2" onClick={handleNuevoExamen} aria-label="Nuevo examen">
              <RefreshCw aria-hidden="true" className="size-3.5" />
              <span>Nuevo examen</span>
            </Button></Pista>
            <Pista texto={"Regenerar"}><Button
              variant="outline"
              className="gap-2"
              onClick={() =>
                generarExamen(
                  examen.empleado,
                  `${examen.transicion.categoriaActual}_${examen.transicion.categoriaDestino}` as
                    | "D_C"
                    | "C_B"
                    | "B_A"
                )
              }
              disabled={generando}
              aria-label="Regenerar"
            >
              {generando ? (
                <Spinner className="size-3.5" />
              ) : (
                <RefreshCw aria-hidden="true" className="size-3.5" />
              )}
              <span>Regenerar</span>
            </Button></Pista>
            <Pista texto={"Imprimir"}><Button className="gap-2" onClick={handleImprimir} aria-label="Imprimir">
              <Printer aria-hidden="true" className="size-3.5" />
              <span>Imprimir</span>
            </Button></Pista>
          </div>
        </div>

        {/* Hoja de examen — visible en pantalla y se imprime */}
        <div>
          <Card
      className="print-area p-6 sm:p-8 print:border-0 print:bg-white print:shadow-none"
      ref={printRef}>
            <ExamenPrintFormat examen={examen} />
          </Card>
        </div>
      </>
    )
  }

  // ── Pantalla de búsqueda / configuración ────────────────────────────────
  return (
    <div className="space-y-4">
      {/* Paso 1: buscar empleado (en la línea de las pestañas) */}
      <TabsToolbar>
        <HeaderSearch
          label="Buscar empleado"
          placeholder="Nombre o número de empleado…"
          value={searchTerm}
          onValueChange={setSearchTerm}
          onSearch={handleSearch}
          loading={buscando}
          onClear={() => {
            setHasSearched(false)
            setEmpleadoSeleccionado(null)
            buscarEmpleado("")
          }}
        />
      </TabsToolbar>

      {/* Resultados de búsqueda */}
      {resultados.length > 0 && !empleadoSeleccionado && (
        <Card>
          <CardContent className="p-0 divide-y">
            {resultados.map((emp) => {
              const cat = extraerCategoria(emp.puesto)
              return (
                <button
                  key={emp.id}
                  onClick={() => handleSeleccionarEmpleado(emp)}
                  className="w-full text-left px-4 py-3 hover:bg-row-hover transition-colors flex items-center gap-3 focus-visible:bg-row-hover"
                >
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted">
                    <User aria-hidden="true" className="size-3.5 text-muted-foreground" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="truncate text-label-sm text-foreground">
                      {nombrePropio(emp.nombre)}
                    </p>
                    <p className="text-body-sm text-muted-foreground truncate">
                      {nombrePropio(emp.departamento) ?? "—"} · {nombrePropio(emp.puesto) ?? "—"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {cat && (
                      <Badge variant="secondary" size="sm">
                        Cat. {cat}
                      </Badge>
                    )}
                    {emp.numero && (
                      <span className="text-body-sm text-muted-foreground">
                        #{emp.numero}
                      </span>
                    )}
                    <ChevronRight aria-hidden="true" className="size-3.5 text-muted-foreground" />
                  </div>
                </button>
              )
            })}
          </CardContent>
        </Card>
      )}

      {/* Empleado seleccionado */}
      {empleadoSeleccionado && (
        <>
          <Card className="border-primary">
            <CardContent className="flex items-center gap-3 p-(--card-padding)">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-md border border-border bg-card">
                <User aria-hidden="true" className="size-4.5 text-primary-text" />
              </div>
              <div className="flex-1">
                <p className="text-label-sm text-foreground">{nombrePropio(empleadoSeleccionado.nombre)}</p>
                <p className="text-body-md text-muted-foreground">
                  {nombrePropio(empleadoSeleccionado.departamento) ?? "—"} ·{" "}
                  {nombrePropio(empleadoSeleccionado.puesto) ?? "—"}
                  {empleadoSeleccionado.numero && (
                    <> · <strong>#{empleadoSeleccionado.numero}</strong></>
                  )}
                </p>
              </div>
              <Button type="button" variant="ghost" size="icon-sm" className="shrink-0 text-muted-foreground hover:text-foreground"
                onClick={() => setEmpleadoSeleccionado(null)} aria-label="Quitar empleado seleccionado">
                <X aria-hidden="true" />
              </Button>
            </CardContent>
          </Card>

          {/* Paso 2: seleccionar transición */}
          <div className="space-y-2">
            <p className={SECTION_TITLE}>
              Tipo de examen (categoría)
            </p>
            {transiciones.length === 0 ? (
              <p className="text-body-md text-muted-foreground">
                No hay reglas de examen configuradas para este departamento.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {transiciones.map((t) => {
                  const key = `${t.categoriaActual}_${t.categoriaDestino}`
                  const isAuto =
                    extraerCategoria(empleadoSeleccionado.puesto) ===
                    t.categoriaActual
                  const selected = transicionSeleccionada === key
                  return (
                    <Card key={key} asChild interactive>
                    <button
                      type="button"
                      onClick={() => setTransicionSeleccionada(key)}
                      aria-pressed={selected}
                      className={cn("p-4 text-left", selected && "border-primary")}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-heading-md">
                          {t.etiqueta}
                        </span>
                        {isAuto && (
                          <Badge size="sm">
                            Actual
                          </Badge>
                        )}
                      </div>
                      <p className="text-body-md text-muted-foreground">
                        {t.numPreguntas} preguntas aleatorias
                      </p>
                    </button>
                    </Card>
                  )
                })}
              </div>
            )}
          </div>

          {/* Paso 3: generar */}
          {transicionSeleccionada && (
            <div className="flex justify-end pt-4">
              <Pista texto={"Generar Examen"}><Button
                onClick={handleGenerar}
                disabled={generando}
                className="gap-2 px-8"
                aria-label="Generar Examen"
              >
                {generando ? (
                  <Spinner />
                ) : (
                  <FileText aria-hidden="true" />
                )}
                <span>Generar Examen</span>
              </Button></Pista>
            </div>
          )}
        </>
      )}

      {/* Estado vacío: antes de buscar vs sin resultados */}
      {resultados.length === 0 && !buscando && !empleadoSeleccionado && !hasSearched && (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <FileText aria-hidden="true" className="mb-4 size-12" />
          <p className="text-label-sm text-foreground">Generador de Exámenes</p>
          <p className="text-body-md mt-1 text-center max-w-xs">
            Busca un empleado por nombre o número para generar su examen de
            promoción con preguntas aleatorias de su departamento.
          </p>
        </div>
      )}
      {resultados.length === 0 && !buscando && !empleadoSeleccionado && hasSearched && (
        <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
          <Search aria-hidden="true" className="mb-3 size-10" />
          <p className="text-label-sm">Sin resultados</p>
          <p className="text-body-md mt-1 text-center max-w-xs">
            No encontramos empleados para &quot;{searchTerm}&quot;. Revisa el nombre o número e intenta de nuevo.
          </p>
        </div>
      )}

      {error && <Alert variant="destructive"><BadgeAlert aria-hidden="true" className="size-4" /><AlertDescription>{error}</AlertDescription></Alert>}
    </div>
  )
}
