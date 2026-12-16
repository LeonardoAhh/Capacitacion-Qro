"use client"

import { CalendarClock } from "lucide-react"
import { Alert, AlertTitle } from "@/components/ui/alert"
import { useRecepcionFisicos } from "@/lib/hooks/useRecepcionFisicos"
import { useRestante } from "@/components/maintenance-countdown"
import { getVentanaEntrega, semestreEnEntrega } from "@/lib/desempeno/ventana-entrega"

const DIAS_DE_AVISO = 3

/** 07:42:15 (las horas pasan de 24 si faltan días); "--:--:--" hasta el primer tic. */
function reloj(segundos: number | null) {
  if (segundos === null) return "--:--:--"
  return [Math.floor(segundos / 3600), Math.floor(segundos / 60) % 60, segundos % 60].map(n => String(n).padStart(2, "0")).join(":")
}

/**
 * Cuenta regresiva del cierre de la recepción de físicos: sale los últimos 3 días (fechas de
 * Catálogos › Parámetros). Al cerrar, la semestral solo se captura en Regularización con Recursos Humanos.
 */
export function AvisoCierreRecepcion() {
  const recepcion = useRecepcionFisicos()
  const periodo = recepcion ? semestreEnEntrega(recepcion) : null
  const ventana = periodo && recepcion ? getVentanaEntrega(periodo, recepcion) : null
  // La captura se bloquea al terminar el último día: a las 00:00 del día siguiente.
  const limite = ventana ? new Date(ventana.fin.getFullYear(), ventana.fin.getMonth(), ventana.fin.getDate() + 1).getTime() : 0
  const segundos = useRestante(limite)
  if (!periodo || !ventana) return null

  const hoy = new Date()
  const restantes = Math.round((ventana.fin.getTime() - new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).getTime()) / 86_400_000)
  if (restantes < 0 || restantes >= DIAS_DE_AVISO) return null

  return (
    <Alert variant="warning" role="status" className="print:hidden">
      <CalendarClock className="size-4" aria-hidden="true" />
      <AlertTitle>
        Quedan <time role="timer" aria-live="off" className="tabular-nums">{reloj(segundos)}</time> para capturar las evaluaciones semestrales {periodo}
      </AlertTitle>
    </Alert>
  )
}
