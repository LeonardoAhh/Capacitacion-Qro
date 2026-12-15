"use client"

import { CalendarClock } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { useRecepcionFisicos } from "@/lib/hooks/useRecepcionFisicos"
import { getVentanaEntrega, semestreEnEntrega } from "@/lib/desempeno/ventana-entrega"

const DIAS_DE_AVISO = 3
const FECHA = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long" })

/**
 * Aviso de cierre de la recepción de físicos: sale los últimos 3 días (fechas de Catálogos ›
 * Parámetros). Al cerrar, la semestral solo se captura en Regularización con Recursos Humanos.
 */
export function AvisoCierreRecepcion() {
  const recepcion = useRecepcionFisicos()
  const periodo = recepcion ? semestreEnEntrega(recepcion) : null
  const ventana = periodo && recepcion ? getVentanaEntrega(periodo, recepcion) : null
  if (!periodo || !ventana) return null

  const hoy = new Date()
  const restantes = Math.round((ventana.fin.getTime() - new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).getTime()) / 86_400_000)
  if (restantes < 0 || restantes >= DIAS_DE_AVISO) return null

  const cierre = FECHA.format(ventana.fin)
  // shortcut: aviso temporal por la prórroga de JUN-NOV 2026 (falla del 14 dic); regresar al texto de abajo al terminar.
  // const titulo = restantes === 0
  //   ? `Hoy, ${cierre}, es el último día para capturar las evaluaciones semestrales ${periodo}`
  //   : restantes === 1
  //     ? `Mañana, ${cierre}, es el último día para capturar las evaluaciones semestrales ${periodo}`
  //     : `Quedan ${restantes + 1} días para capturar las evaluaciones semestrales ${periodo}: cierra el ${cierre}`
  const titulo = `Ampliamos un día el plazo: puedes capturar las evaluaciones semestrales ${periodo} hasta el ${cierre}`

  return (
    <Alert variant="warning" role="status" className="print:hidden">
      <CalendarClock className="size-4" aria-hidden="true" />
      <AlertTitle>{titulo}</AlertTitle>
      <AlertDescription className="text-body-sm text-muted-foreground">
        Te damos un día más por las fallas que tuvo el sistema el 14 de diciembre en la tarde y noche. Al cerrar el plazo, la captura se bloquea y las faltantes se regularizan en Recursos Humanos.
      </AlertDescription>
    </Alert>
  )
}
