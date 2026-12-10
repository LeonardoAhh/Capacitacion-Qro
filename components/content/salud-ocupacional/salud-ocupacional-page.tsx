"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { BadgeAlert, Plus, RotateCw } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { formatDiaCompleto, MonthCalendar, type CalendarEvent } from "@/components/ui/month-calendar"
import { Skeleton } from "@/components/ui/skeleton"
import { hoyISO } from "@/lib/fechas"
import { useRole } from "@/lib/hooks"
import { notify } from "@/lib/notify"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { cargarMetas } from "@/lib/reclutamiento/parametros"
import {
  actualizarAccidente, cargarAccidentes, crearAccidente, eliminarAccidente, enRacha, marcadorAccidente, pendientesSeguimiento, racha, resumenMes, TONO_RACHA,
  type Accidente, type DatosAccidente,
} from "@/lib/salud-ocupacional"
import { AccidenteDialog } from "./accidente-dialog"
import { AccidenteRecord } from "./accidente-record"
import { AccidentesDetalle } from "./accidentes-detalle"
import { IndicadoresAccidentes } from "./indicadores-accidentes"

// Registrar va en su asistente; editar y eliminar, en la ficha del accidente.
type Dialogo = { modo: "crear"; fecha: string } | null

export function SaludOcupacionalPage() {
  const hoy = hoyISO()
  const [month, setMonth] = useState(hoy)
  const [selected, setSelected] = useState(hoy)
  const [detalle, setDetalle] = useState<string | null>(null)
  const [dialogo, setDialogo] = useState<Dialogo>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // Ficha del accidente: toma el accidente de la lista para mostrar lo recién guardado.
  const [fichaId, setFichaId] = useState<string | null>(null)
  const [fichaOpen, setFichaOpen] = useState(false)
  // Accidente recién eliminado: su fila muestra el aviso y cae (RemovedTableRow).
  const [removingId, setRemovingId] = useState<string | null>(null)
  const { canManageSafety } = useRole()
  const [accidentes, setAccidentes] = useState<Accidente[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [meta, setMeta] = useState(0)

  const recargar = useCallback(async () => {
    setLoading(true)
    setLoadError("")
    try {
      const rows = await cargarAccidentes()
      setAccidentes(rows)
    } catch (err) {
      setLoadError(describeSupabaseError(err, "No se pudieron cargar los accidentes"))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([cargarAccidentes(), cargarMetas()])
      .then(([rows, metas]) => { if (active) { setAccidentes(rows); setMeta(metas.meta_incidentes_mes); setLoadError("") } })
      .catch(err => { if (active) setLoadError(describeSupabaseError(err, "No se pudieron cargar los accidentes")) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const listo = !loading && !loadError

  const rachaActual = useMemo(() => racha(accidentes, hoy), [accidentes, hoy])
  const resumen = useMemo(() => resumenMes(accidentes, month, meta), [accidentes, month, meta])
  const pendientes = useMemo(() => pendientesSeguimiento(accidentes), [accidentes])
  const marcadores = useMemo<CalendarEvent[]>(() => accidentes.map(accidente => {
    const { icon, text } = marcadorAccidente(accidente)
    return { id: accidente.id, date: accidente.fecha, title: accidente.colaborador, icon, tone: text }
  }), [accidentes])
  const delDetalle = useMemo(
    () => (detalle ? accidentes.filter(accidente => accidente.fecha === detalle) : []),
    [accidentes, detalle],
  )

  function abrirDia(date: string) {
    if (accidentes.some(accidente => accidente.fecha === date)) setDetalle(date)
  }

  async function guardar(datos: DatosAccidente) {
    const nuevo = await crearAccidente(datos)
    setAccidentes(current => [nuevo, ...current])
    notify.success("Accidente registrado")
    setSelected(datos.fecha)
    setMonth(datos.fecha)
    if (detalle) setDetalle(datos.fecha)
    setDialogo(null)
  }

  /** Autoguardado desde la ficha: sin aviso de éxito (el estado se ve en el encabezado). */
  async function guardarDesdeFicha(accidente: Accidente, datos: DatosAccidente) {
    try {
      const actualizado = await actualizarAccidente(accidente.id, datos)
      setAccidentes(current => current.map(item => item.id === actualizado.id ? actualizado : item))
      return true
    } catch (err) {
      notify.error(describeSupabaseError(err, "No se pudo guardar el accidente"))
      return false
    }
  }

  /** Borrado real desde la ficha; la fila muestra "Accidente eliminado" y cae. */
  async function eliminarDesdeFicha(accidente: Accidente) {
    try {
      await eliminarAccidente(accidente.id)
      // Se marca aquí y no al cerrar: la ficha se cierra en el mismo instante con su onClose anterior.
      setRemovingId(accidente.id)
      return true
    } catch (err) {
      notify.error(describeSupabaseError(err, "No se pudo eliminar el accidente"))
      return false
    }
  }

  // Al terminar la animación sale de la lista; si era el último de su día, se vuelve al calendario.
  function quitarAccidente(id: string) {
    const accidente = accidentes.find(item => item.id === id)
    const restantes = accidentes.filter(item => item.id !== id)
    setAccidentes(restantes)
    setRemovingId(current => current === id ? null : current)
    if (selectedId === id) setSelectedId(null)
    if (accidente && !restantes.some(item => item.fecha === accidente.fecha)) setDetalle(null)
  }

  const modal = <>
    {dialogo && (
      <AccidenteDialog key="nuevo" accidente={null} fecha={dialogo.fecha}
        onClose={() => setDialogo(null)} onSave={guardar} />
    )}
    <AccidenteRecord accidente={accidentes.find(item => item.id === fichaId) ?? null} open={fichaOpen}
      onClose={() => setFichaOpen(false)} onSave={guardarDesdeFicha} onDelete={eliminarDesdeFicha} />
  </>

  if (detalle && delDetalle.length) {
    return <>
      <AccidentesDetalle titulo={formatDiaCompleto(detalle)} accidentes={delDetalle} canEdit={canManageSafety}
        selectedId={selectedId} onSelect={setSelectedId}
        onBack={() => { setDetalle(null); setSelectedId(null) }} onCreate={() => setDialogo({ modo: "crear", fecha: detalle })}
        onView={accidente => { setFichaId(accidente.id); setFichaOpen(true) }}
        removingId={removingId} onRemoved={quitarAccidente} />
      {modal}
    </>
  }

  const crear = () => setDialogo({ modo: "crear", fecha: selected })

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_24rem] 2xl:grid-cols-[minmax(0,1fr)_28rem]">
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] lg:flex lg:min-h-0 lg:flex-col">
        <MonthCalendar month={month} onMonthChange={setMonth} selected={selected} onSelect={setSelected} onActivate={abrirDia}
          events={marcadores} markersOnly countLabel={["accidente", "accidentes"]} label="Calendario de accidentes"
          dayClassName={date => listo && enRacha(date, rachaActual.desde, hoy) ? TONO_RACHA.fondo : undefined}
          actions={canManageSafety && (
            <Button type="button" size="sm" className="hidden md:inline-flex lg:hidden" disabled={!listo} onClick={crear}>
              <Plus aria-hidden="true" />Registrar accidente
            </Button>
          )} />
      </div>

      <aside aria-label="Indicadores de accidentes" className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3 lg:overflow-y-auto">
        {canManageSafety && (
          <Button type="button" size="sm" className="w-full md:hidden lg:inline-flex" disabled={!listo} onClick={crear}>
            <Plus aria-hidden="true" />Registrar accidente
          </Button>
        )}
        {loadError
          ? (
            <Alert variant="destructive" className="grid gap-3">
              <BadgeAlert className="size-4" aria-hidden="true" />
              <AlertDescription>{loadError}</AlertDescription>
              <div>
                <Button type="button" variant="outline" size="sm" onClick={() => void recargar()}>
                  <RotateCw aria-hidden="true" />Reintentar
                </Button>
              </div>
            </Alert>
          )
          : loading
            ? (
              <div role="status" aria-busy="true" aria-label="Cargando indicadores" className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)]">
                <span className="sr-only">Cargando indicadores…</span>
                <Skeleton className="h-28 rounded-xl" />
                <Skeleton className="h-28 rounded-xl" />
                <Skeleton className="h-44 rounded-xl" />
                <Skeleton className="h-24 rounded-xl" />
              </div>
            )
            : <IndicadoresAccidentes rachaActual={rachaActual} resumen={resumen} mes={month} pendientes={pendientes} />}
      </aside>

      {modal}
    </div>
  )
}
