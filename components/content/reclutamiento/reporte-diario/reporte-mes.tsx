"use client"

import { useParametrosReclutamiento } from "@/lib/reclutamiento/parametros"
import { useMemo, useState } from "react"
import { Flag, Save, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { MonthCalendar, type CalendarEvent } from "@/components/ui/month-calendar"
import { SummaryStrip } from "@/components/ui/summary-strip"
import { deISO } from "@/lib/fechas"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import {
  festivosDelAnio, formatMes, picosDelMes, SIN_AREA, resumenPorDia, tonoAusentismo, totalesDelMes,
  type PlantillaDelReporte, type ReporteFila, type ReporteResumen,
} from "@/lib/reclutamiento/reporte-diario"

// Puntos del calendario con los tokens de estado de design.md (--warning para puntos).
const PUNTO_AUSENTISMO = { success: "bg-success", warning: "bg-warning", destructive: "bg-destructive" } as const

const DIA_SEMANA = new Intl.DateTimeFormat("es-MX", { weekday: "long" })

export function ReporteMes({ mes, filas, cargando, plantilla, errorPlantilla, puedeEditar, guardado, anterior, guardando, onCambiarMes, onAbrirDia, onGuardar, onCerrar }: {
  mes: string
  filas: ReporteFila[]
  cargando: boolean
  /** null mientras carga. */
  plantilla: PlantillaDelReporte | null
  errorPlantilla: boolean
  puedeEditar: boolean
  /** El mes ya está en la base: el botón dice Actualizar. */
  guardado: boolean
  /** Reporte guardado del mes anterior, para comparar el ausentismo. */
  anterior?: ReporteResumen
  guardando: boolean
  onCambiarMes: (mes: string) => void
  onAbrirDia: (dia: string) => void
  onGuardar: () => void
  onCerrar: () => void
}) {
  const [seleccionado, setSeleccionado] = useState("")
  // Meta de ausentismo y festivos: parametros_reclutamiento.
  const { parametros } = useParametrosReclutamiento()
  const dias = useMemo(() => resumenPorDia(filas, mes), [filas, mes])
  const totales = useMemo(() => totalesDelMes(filas, mes), [filas, mes])
  const picos = useMemo(
    () => picosDelMes(filas, mes, plantilla?.areaPorEmpleado ?? new Map()),
    [filas, mes, plantilla],
  )
  const detalleArea = errorPlantilla ? "No se pudo cargar la plantilla"
    : !picos.area ? "Sin incidencias"
    : picos.area === SIN_AREA ? SIN_AREA : nombrePropio(picos.area)

  const eventos = useMemo<CalendarEvent[]>(() => {
    if (!parametros) return []
    const festivos = festivosDelAnio(Number(mes.slice(0, 4)), parametros.festivos)
    return dias.flatMap(({ dia, incidencias, pctAusentismo }) => {
      const fecha = `${mes}-${dia}`
      const festivo = festivos[fecha.slice(5)]
      return [
        ...(incidencias ? [{ id: `i-${dia}`, date: fecha, title: incidencias === 1 ? "1 incidencia" : `${incidencias} incidencias`, tone: PUNTO_AUSENTISMO[tonoAusentismo(pctAusentismo ?? 0, parametros.meta_ausentismo)] }] : []),
        ...(festivo ? [{ id: `f-${dia}`, date: fecha, title: festivo, icon: Flag, tone: "text-info" }] : []),
      ]
    })
  }, [dias, mes, parametros])

  const conDatos = new Set(dias.filter(dia => dia.pctAusentismo !== undefined || dia.incidencias).map(dia => dia.dia))
  const hayFilas = filas.length > 0

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
      {hayFilas || cargando ? (
        <div className="shrink-0">
          <SummaryStrip loading={cargando || !parametros || (!plantilla && !errorPlantilla)} items={[
            { label: "Empleados", value: totales.total_empleados, detail: `en ${formatMes(mes)}` },
            { label: "Incidencias", value: totales.total_incidencias, detail: `${totales.pct_ausentismo.toFixed(2)}% de ausentismo`, tone: totales.total_incidencias ? "text-warning-deep" : undefined,
              cambio: cambioAusentismo(totales.pct_ausentismo, anterior) },
            { label: "Día pico", value: picos.incidenciasDia, detail: picos.dia ? `${DIA_SEMANA.format(deISO(`${mes}-${picos.dia}`))} ${Number(picos.dia)}` : "Sin incidencias" },
            { label: "Área con más incidencias", value: picos.incidenciasArea, detail: detalleArea },
          ]} />
        </div>
      ) : (
        <div className="shrink-0">
          <EmptyState size="sm" title={`Sin reporte de ${formatMes(mes)}.`} description={puedeEditar ? "Carga o abre otro mes." : "Abre otro mes."} />
        </div>
      )}

      <MonthCalendar
        month={`${mes}-01`}
        onMonthChange={fecha => { setSeleccionado(""); onCambiarMes(fecha.slice(0, 7)) }}
        selected={seleccionado}
        onSelect={setSeleccionado}
        onActivate={fecha => { if (fecha.startsWith(mes) && conDatos.has(fecha.slice(8))) onAbrirDia(fecha.slice(8)) }}
        events={eventos}
        countLabel={["marca", "marcas"]}
        label={`Calendario de asistencia de ${formatMes(mes)}`}
        actions={<>
          {puedeEditar && hayFilas && (
            <Button type="button" size="sm" loading={guardando} onClick={onGuardar}>
              <Save aria-hidden="true" />{guardado ? "Actualizar" : "Guardar"}
            </Button>
          )}
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Cerrar reporte" disabled={guardando} onClick={onCerrar}>
            <X aria-hidden="true" />
          </Button>
        </>}
      />
    </div>
  )
}

/** Ausentismo contra el mes anterior en puntos: bajar es lo bueno. Sin reporte anterior o igual, nada. */
function cambioAusentismo(pct: number, anterior: ReporteResumen | undefined) {
  const puntos = anterior ? Math.round((pct - anterior.pct_ausentismo) * 100) / 100 : 0
  if (!puntos) return undefined
  return { texto: `${Math.abs(puntos).toFixed(2)} pts`, sube: puntos > 0, favorable: puntos < 0, contra: "el mes anterior" }
}
