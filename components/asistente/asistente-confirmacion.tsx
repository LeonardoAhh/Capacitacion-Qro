"use client"

import { useState } from "react"
import { BadgeAlert, BadgeCheck, CalendarClock, ClipboardPen } from "lucide-react"
import { supabase } from "@/lib/supabase/client"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { etiquetaPrioridad, normalizarTarjeta, validarTarjeta, type DatosTarjeta } from "@/lib/kanban"
import { Button } from "@/components/ui/button"
import type { AsistenteConfirmacion, AsistenteRecordatorio } from "@/lib/asistente/conocimiento"
import { guardarRegistroDia } from "@/lib/plantilla/guardar-registro-dia"
import {
  formatCount, formatMinutes, INCUMPLIMIENTOS_CONFIG, OMISIONES_MARCAJE_CONFIG, RETARDOS_CONFIG, tipoLabels,
  type RegistroPorDiaConfig,
} from "@/lib/plantilla/registros-por-dia"
import { notify } from "@/lib/notify"
import { nombrePropio } from "@/lib/texto/nombre-propio"

const CONFIG: Record<AsistenteConfirmacion["tipo"], RegistroPorDiaConfig> = {
  retardo: RETARDOS_CONFIG,
  omision: OMISIONES_MARCAJE_CONFIG,
  incumplimiento: INCUMPLIMIENTOS_CONFIG,
}

const TITULO: Record<AsistenteConfirmacion["tipo"], string> = {
  retardo: "Registrar retardo",
  omision: "Registrar omisión de marcaje",
  incumplimiento: "Registrar incumplimiento",
}

type Estado = "pendiente" | "guardando" | "guardado" | "cancelado"

/** El resultado se recuerda en este navegador: al recargar el chat la tarjeta no vuelve a pedir confirmar. */
const clave = (id: string) => `asistente-confirmacion:${id}`
function leerEstado(id: string): Estado {
  try {
    const guardado = window.localStorage.getItem(clave(id))
    return guardado === "guardado" || guardado === "cancelado" ? guardado : "pendiente"
  } catch {
    return "pendiente"
  }
}

const formatoFecha = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })
    .format(new Date(`${iso}T00:00:00Z`))

/**
 * Registro que propone el asistente (retardo, omisión o incumplimiento). Nada se guarda hasta
 * Confirmar; se guarda con la misma función que la captura de Incidencias.
 */
export function ConfirmacionRegistro({ propuesta }: { propuesta: AsistenteConfirmacion }) {
  const config = CONFIG[propuesta.tipo]
  const [estado, setEstado] = useState<Estado>(() => leerEstado(propuesta.id))
  const [error, setError] = useState<string | null>(null)

  const describir = (valores: AsistenteConfirmacion["valores"]) => {
    const detalle = config.conMinutos ? formatMinutes(valores.minutos) : tipoLabels(config, valores.tipos).join(", ")
    return detalle ? `${formatCount(valores.cantidad, config)} (${detalle})` : formatCount(valores.cantidad, config)
  }

  const terminar = (final: Exclude<Estado, "pendiente" | "guardando">) => {
    setEstado(final)
    try { window.localStorage.setItem(clave(propuesta.id), final) } catch { /* sin almacenamiento */ }
  }

  const confirmar = async () => {
    setEstado("guardando")
    setError(null)
    const resultado = await guardarRegistroDia(config, propuesta.numero, propuesta.fecha, propuesta.valores, propuesta.anterior)
    if (!resultado.success) {
      setEstado("pendiente")
      setError(resultado.error)
      return
    }
    terminar("guardado")
    notify.success(`${TITULO[propuesta.tipo].replace("Registrar ", "")} guardado`, { description: nombrePropio(propuesta.nombre) ?? undefined })
  }

  const cerrada = estado === "guardado" || estado === "cancelado"

  return (
    <section aria-label={TITULO[propuesta.tipo]} className="mt-2 rounded-md border bg-card p-3">
      <div className="flex items-start gap-2.5">
        <ClipboardPen className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-label-sm text-foreground">{TITULO[propuesta.tipo]}</p>
          <p className="text-body-sm text-foreground">
            {nombrePropio(propuesta.nombre)} <span className="tabular-nums text-muted-foreground">· {propuesta.numero}</span>
          </p>
          <p className="text-body-sm text-muted-foreground">{formatoFecha(propuesta.fecha)}</p>
          <p className="text-body-sm text-foreground">
            {propuesta.anterior
              ? <>Ya tenía {describir(propuesta.anterior)}; quedará en <strong className="font-semibold">{describir(propuesta.valores)}</strong>.</>
              : <strong className="font-semibold">{describir(propuesta.valores)}</strong>}
          </p>
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-2 flex items-start gap-1.5 text-body-sm text-destructive">
          <BadgeAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{error}
        </p>
      )}

      <div className="mt-3 flex items-center justify-end gap-2" aria-live="polite">
        {cerrada ? (
          <p className="flex items-center gap-1.5 text-body-sm text-muted-foreground">
            {estado === "guardado" && <BadgeCheck className="size-4 text-success" aria-hidden="true" />}
            {estado === "guardado" ? "Guardado" : "Cancelado"}
          </p>
        ) : (
          <>
            <Button type="button" variant="ghost" size="sm" disabled={estado === "guardando"} onClick={() => terminar("cancelado")}>Cancelar</Button>
            <Button type="button" size="sm" loading={estado === "guardando"} onClick={() => void confirmar()}>Confirmar</Button>
          </>
        )}
      </div>
    </section>
  )
}

/**
 * Tarjeta de Kanban que propone el asistente. Se crea solo al pulsar Confirmar, con la misma
 * normalización y validación que el formulario del Kanban.
 */
export function ConfirmacionRecordatorio({ propuesta }: { propuesta: AsistenteRecordatorio }) {
  const [estado, setEstado] = useState<Estado>(() => leerEstado(propuesta.id))
  const [error, setError] = useState<string | null>(null)

  const terminar = (final: Exclude<Estado, "pendiente" | "guardando">) => {
    setEstado(final)
    try { window.localStorage.setItem(clave(propuesta.id), final) } catch { /* sin almacenamiento */ }
  }

  const confirmar = async () => {
    const datos: DatosTarjeta = normalizarTarjeta({
      tipo: propuesta.tipo,
      estado: "por_hacer",
      prioridad: propuesta.prioridad,
      titulo: propuesta.titulo,
      descripcion: propuesta.descripcion,
      fecha_inicio: null,
      fecha_limite: propuesta.fecha_limite,
      responsable_id: propuesta.responsable_id,
      repeticion: "ninguna",
      colaboradores: [],
    })
    const invalido = validarTarjeta(datos)
    if (invalido) { setError(invalido); return }
    setEstado("guardando")
    setError(null)
    const { error: dbError } = await supabase.from("kanban_tarjetas").insert(datos)
    if (dbError) {
      setEstado("pendiente")
      setError(describeSupabaseError(dbError, "No se pudo crear la tarjeta"))
      return
    }
    terminar("guardado")
    notify.success(propuesta.tipo === "recordatorio" ? "Recordatorio creado" : "Actividad creada", { description: datos.titulo })
  }

  const cerrada = estado === "guardado" || estado === "cancelado"
  const titulo = propuesta.tipo === "recordatorio" ? "Crear recordatorio" : "Crear actividad"

  return (
    <section aria-label={titulo} className="mt-2 rounded-md border bg-card p-3">
      <div className="flex items-start gap-2.5">
        <CalendarClock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-label-sm text-foreground">{titulo}</p>
          <p className="break-words text-body-sm font-semibold text-foreground">{propuesta.titulo}</p>
          {propuesta.descripcion && <p className="break-words text-body-sm text-muted-foreground">{propuesta.descripcion}</p>}
          <p className="text-body-sm text-muted-foreground">
            {propuesta.fecha_limite ? `Vence ${formatoFecha(propuesta.fecha_limite)}` : "Sin fecha límite"}
            {" · "}Prioridad {etiquetaPrioridad(propuesta.prioridad).toLocaleLowerCase("es-MX")}
          </p>
          <p className="text-body-sm text-muted-foreground">Responsable: {nombrePropio(propuesta.responsable_nombre)}</p>
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-2 flex items-start gap-1.5 text-body-sm text-destructive">
          <BadgeAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{error}
        </p>
      )}

      <div className="mt-3 flex items-center justify-end gap-2" aria-live="polite">
        {cerrada ? (
          <p className="flex items-center gap-1.5 text-body-sm text-muted-foreground">
            {estado === "guardado" && <BadgeCheck className="size-4 text-success" aria-hidden="true" />}
            {estado === "guardado" ? "Creada en Kanban" : "Cancelado"}
          </p>
        ) : (
          <>
            <Button type="button" variant="ghost" size="sm" disabled={estado === "guardando"} onClick={() => terminar("cancelado")}>Cancelar</Button>
            <Button type="button" size="sm" loading={estado === "guardando"} onClick={() => void confirmar()}>Confirmar</Button>
          </>
        )}
      </div>
    </section>
  )
}
