"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { CopyPlus } from "lucide-react"
import { BotonNuevo } from "@/components/content/catalogos/catalogo-partes"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { HeaderSearch } from "@/components/ui/header-search"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SkeletonList } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { TabsBar, TabsToolbar, TabsToolbarProvider } from "@/components/ui/tabs-toolbar"
import { useRole } from "@/lib/hooks"
import { notify } from "@/lib/notify"
import { cargarTabulador, copiarTabulador } from "@/lib/reclutamiento/tabulador-datos"
import { coincide, PESOS, porArea, TIPOS_TABULADOR, type PuestoTabulador, type TipoTabulador } from "@/lib/reclutamiento/tabulador"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { cn } from "@/lib/utils"
import { TabuladorPuestoDialog } from "./tabulador-puesto-dialog"
import { recordado, recordar, useRecordado } from "@/lib/reclutamiento/memoria"
import { useContextoAsistente } from "@/lib/asistente/contexto-pantalla"
import { SectionTitle } from "@/components/ui/section-title"


/**
 * Tabulador de sueldos (Reclutamiento), como /overview/tabulador de rys: sindicalizado y no
 * sindicalizado, puestos por área con sueldo diario y mensual del año elegido. Dev agrega, edita,
 * quita y copia el tabulador al año siguiente para actualizarlo.
 */
export function TabuladorPage() {
  const { role } = useRole()
  const puedeEditar = role === "dev"
  const [puestos, setPuestos] = useState<PuestoTabulador[] | null>(() => recordado("tabulador"))
  const [error, setError] = useState<string | null>(null)
  const [tipo, setTipo] = useState<TipoTabulador>("sindicalizado")
  const [anioElegido, setAnioElegido] = useRecordado<number | null>("tabulador.anio", null)
  const [busqueda, setBusqueda] = useRecordado("tabulador.busqueda", "")
  const [editando, setEditando] = useState<PuestoTabulador | "nuevo" | null>(null)
  // El último puesto abierto queda marcado al cerrar el diálogo o al volver a la pantalla.
  const [ultimoId, setUltimoId] = useRecordado<string | null>("tabulador.ultimo", null)
  const editar = (p: PuestoTabulador) => { setEditando(p); setUltimoId(p.id) }
  const [copiando, setCopiando] = useState(false)
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null)

  const cargar = useCallback(async () => {
    try {
      setPuestos(recordar("tabulador", await cargarTabulador()))
      setError(null)
    } catch (err) {
      setError(describeSupabaseError(err, "No se pudo cargar el tabulador"))
    }
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar solo cambia el estado después de un await; el análisis no lo distingue.
  useEffect(() => { void cargar() }, [cargar])

  const anios = useMemo(() => [...new Set((puestos ?? []).map(p => p.anio))].sort((a, b) => b - a), [puestos])
  // Por defecto, el año más reciente.
  const anio = anioElegido !== null && anios.includes(anioElegido) ? anioElegido : anios[0] ?? new Date().getFullYear()
  useContextoAsistente("tabulador", { "Año del tabulador": String(anio), "Búsqueda": busqueda })
  const delAnio = (puestos ?? []).filter(p => p.anio === anio)
  const grupos = porArea(delAnio.filter(p => p.tipo === tipo && (!busqueda.trim() || coincide(p, busqueda))))
  const areas = useMemo(() => [...new Set((puestos ?? []).map(p => p.area))].sort((a, b) => a.localeCompare(b, "es")), [puestos])

  async function copiarAlSiguiente() {
    const ok = await notify.confirm({
      title: `¿Copiar el tabulador a ${anio + 1}?`,
      description: `Se copian los ${delAnio.length} puestos de ${anio} a ${anio + 1} para que ahí actualices los sueldos. ${anio} no cambia.`,
      confirmLabel: "Copiar",
      size: "xs",
    })
    if (!ok || !puestos) return
    setCopiando(true)
    const fallo = await copiarTabulador(puestos, anio)
    setCopiando(false)
    if (fallo) { notify.error(fallo); return }
    notify.success(`Tabulador ${anio + 1} listo para actualizar`)
    await cargar()
    setAnioElegido(anio + 1)
  }

  return (
    <TabsToolbarProvider value={toolbar}>
      <Tabs value={tipo} onValueChange={valor => setTipo(valor as TipoTabulador)}>
        <TabsBar slotRef={setToolbar}>
          <TabsList aria-label="Tipo de tabulador">
            {TIPOS_TABULADOR.map(t => (
              <TabsTrigger key={t.value} value={t.value}>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </TabsBar>
      </Tabs>
      <TabsToolbar>
        <HeaderSearch label="Buscar en el tabulador" placeholder="Buscar puesto o área…" value={busqueda} onValueChange={setBusqueda} />
        {anios.length > 0 && (
          <Select value={String(anio)} onValueChange={valor => setAnioElegido(Number(valor))}>
            <SelectTrigger size="sm" aria-label="Año del tabulador" className="w-auto"><SelectValue /></SelectTrigger>
            <SelectContent>{anios.map(a => <SelectItem key={a} value={String(a)}>{a}</SelectItem>)}</SelectContent>
          </Select>
        )}
        {puedeEditar && delAnio.length > 0 && !anios.includes(anio + 1) && (
          <Button size="sm" variant="outline" disabled={copiando} onClick={() => void copiarAlSiguiente()}
            aria-label={`Copiar el tabulador a ${anio + 1}`}>
            <CopyPlus aria-hidden="true" /><span className="hidden @3xl:inline">Copiar a {anio + 1}</span>
          </Button>
        )}
        {puedeEditar && <BotonNuevo label="Agregar puesto" onClick={() => setEditando("nuevo")} />}
      </TabsToolbar>

      {error ? (
        <ErrorState fullScreen={false} title="No se pudo cargar el tabulador" description={error} primaryAction={{ label: "Reintentar", onClick: () => void cargar() }} />
      ) : !puestos ? (
        <SkeletonList label="Cargando tabulador" />
      ) : grupos.length === 0 ? (
        <EmptyState ilustracion={busqueda.trim() ? undefined : "carpeta"}>{busqueda.trim() ? "Ningún puesto coincide con la búsqueda." : `Aún no hay puestos en el tabulador ${anio}.`}</EmptyState>
      ) : (
        // Mosaico de áreas: 1 columna, 2 desde xl y 3 desde 2xl, que se llenan de arriba abajo (CSS columns)
        // para no dejar huecos junto a un área larga. El espacio vertical va en cada área (mb), porque en
        // columnas un margen superior desalinearía la primera de cada columna.
        <div className="gap-4 xl:columns-2 2xl:columns-3">
          {grupos.map(([area, lista], indice) => (
            <section key={area} aria-labelledby={`tabulador-area-${indice}`} className="mb-6 break-inside-avoid space-y-2 dense:mb-4">
              <SectionTitle id={`tabulador-area-${indice}`} count={lista.length}>
                {nombrePropio(area)}
              </SectionTitle>
              <Card className="min-w-0 overflow-hidden">
                <Table className="table-fixed">
                  <caption className="sr-only">Sueldos {anio} de {nombrePropio(area)}</caption>
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col">Puesto</TableHead>
                      <TableHead scope="col" className="w-28 text-right">Diario</TableHead>
                      <TableHead scope="col" className="w-28 text-right">Mensual</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lista.map(p => (
                      <TableRow key={p.id} marca={JSON.stringify(p)} data-state={p.id === ultimoId ? "selected" : undefined} className={cn(puedeEditar && "cursor-pointer")} onClick={puedeEditar ? () => editar(p) : undefined}>
                        <TableCell>
                          {puedeEditar ? (
                            <button type="button" onClick={event => { event.stopPropagation(); editar(p) }}
                              className="block w-full truncate rounded-md text-left text-label-sm text-foreground">
                              {nombrePropio(p.puesto)}
                            </button>
                          ) : <span className="block truncate text-label-sm text-foreground">{nombrePropio(p.puesto)}</span>}
                        </TableCell>
                        <TableCell className="text-right text-body-sm text-muted-foreground">{PESOS.format(p.sueldo_diario)}</TableCell>
                        <TableCell className="text-right text-foreground">{PESOS.format(p.sueldo_mensual)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
            </section>
          ))}
        </div>
      )}

      {puedeEditar && (
        <TabuladorPuestoDialog puesto={editando} anio={anio} tipo={tipo} areas={areas}
          onClose={() => setEditando(null)} onGuardado={cargar} />
      )}
    </TabsToolbarProvider>
  )
}
