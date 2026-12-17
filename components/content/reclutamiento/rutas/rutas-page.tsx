"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Bus, UserPlus } from "lucide-react"
import { Card } from "@/components/ui/card"
import { EmployeeCell } from "@/components/ui/employee-cell"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { HeaderSearch } from "@/components/ui/header-search"
import { SectionNavLayout, type SectionNavItem } from "@/components/ui/section-nav-layout"
import { SkeletonList } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { TabsBar, TabsToolbar, TabsToolbarProvider } from "@/components/ui/tabs-toolbar"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { cargarRutas, type DatosRutas } from "@/lib/reclutamiento/rutas-datos"
import { mismaRuta, NOMBRE_DIA, turnoDe } from "@/lib/reclutamiento/rutas"
import { RutaDetalle, VISTAS_RUTA } from "./ruta-detalle"

type VistaRuta = (typeof VISTAS_RUTA)[number]["id"]
import { RutaDia } from "./ruta-dia"
import { APARTADO_INGRESOS, IngresosSemana } from "./ingresos-semana"
import { recordado, recordar, useRecordado } from "@/lib/reclutamiento/memoria"
import { useContextoAsistente } from "@/lib/asistente/contexto-pantalla"

/**
 * Rutas de transporte: cada ruta con su ocupación (por turno y por día) e itinerario, y el
 * apartado de ingresos de la semana (formatos impresos y su ruta). La búsqueda encuentra a un
 * empleado en cualquier ruta. La ruta de cada empleado se captura en su ficha de Plantilla.
 */
export function RutasPage() {
  const [datos, setDatos] = useState<DatosRutas | null>(() => recordado("rutas"))
  const [error, setError] = useState<string | null>(null)
  const [rutaId, setRutaId] = useRecordado("rutas.ruta", "")
  const [dia, setDia] = useRecordado<number | null>("rutas.dia", null)
  // Por ruta, el último día abierto: su fila queda marcada al volver.
  const [ultimoDia, setUltimoDia] = useRecordado<Record<string, number>>("rutas.ultimoDia", {})
  const [vistaGuardada, setVista] = useRecordado<VistaRuta>("rutas.vista", "ocupacion")
  // Una vista guardada que ya no existe ("dias", hoy dentro de Ocupación) cae en Ocupación.
  const vista = VISTAS_RUTA.some(v => v.id === vistaGuardada) ? vistaGuardada : "ocupacion"
  const [busqueda, setBusqueda] = useRecordado("rutas.busqueda", "")
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null)

  const cargar = useCallback(async () => {
    try {
      setDatos(recordar("rutas", await cargarRutas()))
      setError(null)
    } catch (err) {
      setError(describeSupabaseError(err, "No se pudieron cargar las rutas"))
    }
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar solo cambia el estado después de un await; el análisis no lo distingue.
  useEffect(() => { void cargar() }, [cargar])

  const rutas = useMemo(() => datos?.catalogo.rutas ?? [], [datos])
  const empleadosPorRuta = useMemo(() => new Map(rutas.map(ruta => [
    ruta.id, (datos?.empleados ?? []).filter(empleado => mismaRuta(empleado.ruta, ruta.nombre)),
  ])), [rutas, datos])
  const items = useMemo<SectionNavItem<string>[]>(() => [
    { id: APARTADO_INGRESOS, label: "Ingresos de la semana", icon: UserPlus },
    ...rutas.map(ruta => ({ id: ruta.id, label: ruta.nombre, icon: Bus, count: empleadosPorRuta.get(ruta.id)?.length })),
  ], [rutas, empleadosPorRuta])
  const activa = rutas.find(ruta => ruta.id === rutaId) ?? rutas[0]
  const enIngresos = rutaId === APARTADO_INGRESOS || !activa
  useContextoAsistente("rutas", {
    "Apartado de Rutas": enIngresos ? "Ingresos de la semana" : `Ruta ${activa.nombre}`,
    "Vista": enIngresos ? null : VISTAS_RUTA.find(v => v.id === vista)?.label,
    "Día abierto": !enIngresos && dia !== null ? NOMBRE_DIA[dia] : null,
    "Búsqueda": busqueda,
  })

  const q = busqueda.trim().toLowerCase()
  const encontrados = q
    ? (datos?.empleados ?? []).filter(e => e.numero.toLowerCase().includes(q) || e.nombre.toLowerCase().includes(q))
    : []

  if (error) return <ErrorState fullScreen={false} title="No se pudieron cargar las rutas" description={error} primaryAction={{ label: "Reintentar", onClick: () => void cargar() }} />
  if (!datos) {
    return (
      <SkeletonList label="Cargando rutas" />
    )
  }

  const empleados = activa ? empleadosPorRuta.get(activa.id) ?? [] : []

  return (
    <TabsToolbarProvider value={toolbar}>
      <SectionNavLayout label="Rutas de transporte" items={items} value={enIngresos ? APARTADO_INGRESOS : activa.id}
        onValueChange={id => { setRutaId(id); setDia(null); setBusqueda("") }}>
        <Tabs value={vista} onValueChange={valor => setVista(valor as VistaRuta)}>
        <TabsBar slotRef={setToolbar}>
          {enIngresos ? (
            <p className="text-body-sm text-muted-foreground">Formatos y ruta de quienes ingresan en la semana</p>
          ) : !q && dia === null && (
            <TabsList aria-label={`Vistas de ${activa.nombre}`}>
              {VISTAS_RUTA.map(v => <TabsTrigger key={v.id} value={v.id}>{v.label}</TabsTrigger>)}
            </TabsList>
          )}
        </TabsBar>
        {!enIngresos && <TabsToolbar>
          <HeaderSearch label="Buscar empleado en las rutas" placeholder="Buscar por número o nombre…" value={busqueda} onValueChange={setBusqueda} />
        </TabsToolbar>}

        {enIngresos ? (
          <IngresosSemana catalogo={datos.catalogo} />
        ) : q ? (
          encontrados.length === 0 ? <EmptyState>Ningún empleado con ruta coincide con la búsqueda.</EmptyState> : (
            <Card className="min-w-0 overflow-hidden">
              <Table className="table-fixed">
                <caption className="sr-only">Empleados encontrados y su ruta</caption>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Empleado</TableHead>
                    <TableHead scope="col" className="hidden sm:table-cell">Ruta</TableHead>
                    <TableHead scope="col" className="hidden md:table-cell">Parada</TableHead>
                    <TableHead scope="col" className="w-20 text-right">Turno</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {encontrados.map(e => (
                    <TableRow key={e.numero} marca={JSON.stringify(e)}>
                      <TableCell><EmployeeCell numero={e.numero} nombre={e.nombre} hidden={[{ text: e.ruta, from: "sm" }, { text: e.parada, from: "md" }]} /></TableCell>
                      <TableCell className="hidden truncate text-body-sm text-muted-foreground sm:table-cell">{e.ruta}</TableCell>
                      <TableCell className="hidden truncate text-body-sm text-muted-foreground md:table-cell">{nombrePropio(e.parada) ?? "-"}</TableCell>
                      <TableCell className="text-right">{turnoDe(e, datos.catalogo)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )
        ) : dia !== null ? (
          <RutaDia ruta={activa} dia={dia} empleados={empleados} catalogo={datos.catalogo} onBack={() => setDia(null)} />
        ) : (
          <RutaDetalle ruta={activa} empleados={empleados} catalogo={datos.catalogo} ultimoDia={ultimoDia[activa.id]}
            onAbrirDia={d => { setDia(d); setUltimoDia(actual => ({ ...actual, [activa.id]: d })) }} />
        )}
        </Tabs>
      </SectionNavLayout>

    </TabsToolbarProvider>
  )
}
