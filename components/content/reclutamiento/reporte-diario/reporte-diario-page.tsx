"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useHeaderTrail } from "@/components/ui/header-trail"
import { useRole } from "@/lib/hooks"
import { notify } from "@/lib/notify"
import { borrarReporte, cargarPlantillaDelReporte, cargarReporte, guardarReporte, listarReportes } from "@/lib/reclutamiento/reporte-diario-datos"
import { formatMes, resumenPorDia, totalesDelMes, type PlantillaDelReporte, type ReporteFila, type ReporteResumen } from "@/lib/reclutamiento/reporte-diario"
import { ReporteDia } from "./reporte-dia"
import { ReporteInicio } from "./reporte-inicio"
import { ReporteMes } from "./reporte-mes"
import { mesAnterior } from "@/lib/reclutamiento/indicadores"
import { recordado, recordar, useRecordado } from "@/lib/reclutamiento/memoria"
import { useContextoAsistente } from "@/lib/asistente/contexto-pantalla"

/**
 * Reporte diario de asistencia: se pega el JSON del mes (o se abre uno guardado), se revisa
 * en el calendario y se guarda. Un día abre el detalle por área.
 */
export function ReporteDiarioPage() {
  const { role } = useRole()
  const puedeEditar = role === "dev"
  const [resumenes, setResumenes] = useState<ReporteResumen[] | null>(() => recordado("reportes"))
  const [errorLista, setErrorLista] = useState(false)
  // Filas de todos los meses abiertos o cargados en esta visita.
  const [filas, setFilas] = useRecordado<ReporteFila[]>("reporte.filas", [])
  const [mes, setMes] = useRecordado("reporte.mes", "")
  const [dia, setDia] = useRecordado<string | null>("reporte.dia", null)
  // El último mes abierto queda marcado en la lista al volver.
  const [ultimoMes, setUltimoMes] = useRecordado("reporte.ultimo", "")
  const [cargandoMes, setCargandoMes] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const solicitudRef = useRef(0)

  const cerrarMes = useCallback(() => {
    solicitudRef.current += 1
    setCargandoMes(false)
    setMes("")
    setDia(null)
  }, [setDia, setMes])

  useHeaderTrail(1, mes ? [{ label: formatMes(mes) }] : [], mes ? cerrarMes : undefined)
  useContextoAsistente("reporte", { "Mes abierto del Reporte diario": mes ? formatMes(mes) : null })

  const recargarLista = useCallback(async () => {
    try {
      setResumenes(recordar("reportes", await listarReportes()))
      setErrorLista(false)
    } catch (error) {
      console.error("No se pudieron cargar los reportes diarios:", error)
      setErrorLista(true)
    }
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar solo cambia el estado después de un await; el análisis no lo distingue.
  useEffect(() => { void recargarLista() }, [recargarLista])

  // Plantilla autorizada y área de cada empleado en cp: la usan el resumen del mes y el detalle del día.
  const [plantilla, setPlantilla] = useState<PlantillaDelReporte | null>(() => recordado("plantilla-reporte"))
  const [errorPlantilla, setErrorPlantilla] = useState(false)
  useEffect(() => {
    let activo = true
    cargarPlantillaDelReporte()
      .then(datos => { if (activo) setPlantilla(recordar("plantilla-reporte", datos)) })
      .catch(error => {
        console.error("No se pudo cargar la plantilla autorizada:", error)
        if (activo) setErrorPlantilla(true)
      })
    return () => { activo = false }
  }, [])

  const delMes = useMemo(() => filas.filter(fila => fila.mes === mes), [filas, mes])
  const diasConDatos = useMemo(
    () => resumenPorDia(delMes, mes || "2000-01").filter(d => d.pctAusentismo !== undefined || d.incidencias).map(d => d.dia),
    [delMes, mes],
  )

  async function abrirMes(nuevo: string) {
    setMes(nuevo)
    setUltimoMes(nuevo)
    setDia(null)
    if (filas.some(fila => fila.mes === nuevo) || !resumenes?.some(resumen => resumen.mes === nuevo)) {
      setCargandoMes(false)
      return
    }
    const idSolicitud = ++solicitudRef.current
    setCargandoMes(true)
    try {
      const cargadas = await cargarReporte(nuevo)
      if (solicitudRef.current !== idSolicitud) return
      if (cargadas) setFilas(actuales => [...actuales.filter(fila => fila.mes !== nuevo), ...cargadas])
    } catch (error) {
      if (solicitudRef.current !== idSolicitud) return
      console.error("No se pudo cargar el reporte:", error)
      notify.error("No se pudo cargar el reporte", { description: formatMes(nuevo) })
    } finally {
      if (solicitudRef.current === idSolicitud) setCargandoMes(false)
    }
  }

  function usarCargado(nuevas: ReporteFila[]) {
    if (!puedeEditar) return
    const meses = [...new Set(nuevas.map(fila => fila.mes))].sort()
    setFilas(actuales => [...actuales.filter(fila => !meses.includes(fila.mes)), ...nuevas])
    setMes(meses[0])
    setDia(null)
    notify.success(meses.length === 1 ? "Reporte listo para revisar" : "Reportes listos para revisar", {
      description: meses.length === 1 ? formatMes(meses[0]) : `${meses.length} meses`,
    })
  }

  async function guardar() {
    if (!puedeEditar) return
    setGuardando(true)
    try {
      await guardarReporte(totalesDelMes(delMes, mes), delMes)
      notify.success("Reporte guardado", { description: `${formatMes(mes)}: las incidencias de Plantilla ya se actualizaron.` })
    } catch (error) {
      console.error("No se pudo guardar el reporte:", error)
      if (error instanceof Error && error.cause === "incidencias") {
        notify.error(error.message, { description: "Guarda otra vez para actualizar las incidencias de Plantilla." })
      } else {
        notify.error("No se pudo guardar el reporte")
      }
    } finally {
      // Aunque fallen las incidencias, el reporte pudo quedar guardado.
      await recargarLista()
      setGuardando(false)
    }
  }

  async function borrar(resumen: ReporteResumen) {
    if (!puedeEditar) return
    const ok = await notify.confirm({
      title: "¿Eliminar reporte?",
      description: `Se eliminará el reporte de ${formatMes(resumen.mes)}. No se puede deshacer.`,
      confirmLabel: "Eliminar",
      size: "xs",
      tone: "destructive",
    })
    if (!ok) return
    try {
      await borrarReporte(resumen.id)
      setFilas(actuales => actuales.filter(fila => fila.mes !== resumen.mes))
      notify.success("Reporte eliminado")
      await recargarLista()
    } catch (error) {
      console.error("No se pudo eliminar el reporte:", error)
      notify.error("No se pudo eliminar el reporte")
    }
  }

  if (!mes) {
    return <ReporteInicio resumenes={resumenes} ultimo={ultimoMes} errorLista={errorLista} puedeEditar={puedeEditar} onReintentar={() => void recargarLista()}
      onCargar={usarCargado} onAbrir={mesElegido => void abrirMes(mesElegido)} onBorrar={resumen => void borrar(resumen)} />
  }

  if (dia) {
    return <ReporteDia mes={mes} dia={dia} filas={delMes} plantilla={plantilla} errorPlantilla={errorPlantilla} diasConDatos={diasConDatos} onCambiarDia={setDia} onBack={() => setDia(null)} />
  }

  return <ReporteMes key={mes} mes={mes} filas={delMes} cargando={cargandoMes} plantilla={plantilla} errorPlantilla={errorPlantilla}
    puedeEditar={puedeEditar}
    guardado={Boolean(resumenes?.some(resumen => resumen.mes === mes))} guardando={guardando}
    anterior={resumenes?.find(resumen => resumen.mes === mesAnterior(mes))}
    onCambiarMes={mesElegido => void abrirMes(mesElegido)} onAbrirDia={setDia} onGuardar={() => void guardar()}
    onCerrar={cerrarMes} />
}
