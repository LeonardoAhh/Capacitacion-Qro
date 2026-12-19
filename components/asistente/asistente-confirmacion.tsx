"use client"

import { useState, type ReactNode } from "react"
import { BadgeCheck, CalendarClock, CalendarOff, ClipboardPen, GraduationCap, KeyRound, MoveRight, Printer, UserCog, UserPlus } from "lucide-react"
import { supabase } from "@/lib/supabase/client"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { etiquetaPrioridad, normalizarTarjeta, validarTarjeta, type DatosTarjeta } from "@/lib/kanban"
import { InlineError } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import type { AsistenteAusencia, AsistenteCandidato, AsistenteCursoEmpleado, AsistenteEtapa, AsistenteConfirmacion, AsistenteLocker, AsistenteMovimientoKanban, AsistenteFormatoRecontratacion, AsistenteRecordatorio, AsistenteSeguimientoIngreso } from "@/lib/asistente/conocimiento"
import { useImprimirRecontratacion } from "@/components/content/plantilla/imprimir-recontratacion"
import { revisarAusencia, solicitarAusencia } from "@/lib/reclutamiento/ausencias-datos"
import { cambiarEtapa, crearCandidato } from "@/lib/reclutamiento/candidatos-datos"
import { formatoTelefono } from "@/lib/reclutamiento/candidatos"
import { assignEmployeeLocker } from "@/components/content/ehs-lockers/lockers-data"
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

/** Marco común de las tarjetas por confirmar: qué se hará, el error si falló y Cancelar / Confirmar. */
function TarjetaConfirmacion({ icono: Icono, titulo, estado, error, guardadoLabel, onCancelar, onConfirmar, children }: {
  icono: typeof ClipboardPen
  titulo: string
  estado: Estado
  error: string | null
  /** Texto al terminar, p. ej. "Guardado" o "Creada en Kanban". */
  guardadoLabel: string
  onCancelar: () => void
  onConfirmar: () => void
  children: ReactNode
}) {
  const cerrada = estado === "guardado" || estado === "cancelado"
  return (
    <section aria-label={titulo} className="mt-2 rounded-md border bg-(--card-surface) p-3">
      <div className="flex items-start gap-2.5">
        <Icono className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-label-sm text-foreground">{titulo}</p>
          {children}
        </div>
      </div>

      <InlineError className="mt-2">{error}</InlineError>

      <div className="mt-3 flex items-center justify-end gap-2" aria-live="polite">
        {cerrada ? (
          <p className="flex items-center gap-1.5 text-body-sm text-muted-foreground">
            {estado === "guardado" && <BadgeCheck className="size-4 text-success" aria-hidden="true" />}
            {estado === "guardado" ? guardadoLabel : "Cancelado"}
          </p>
        ) : (
          <>
            <Button type="button" variant="ghost" size="sm" disabled={estado === "guardando"} onClick={onCancelar}>Cancelar</Button>
            <Button type="button" size="sm" loading={estado === "guardando"} onClick={onConfirmar}>Confirmar</Button>
          </>
        )}
      </div>
    </section>
  )
}

/** Estado de una tarjeta por confirmar, recordado en este navegador al terminar. */
function useEstadoConfirmacion(id: string) {
  const [estado, setEstado] = useState<Estado>(() => leerEstado(id))
  const [error, setError] = useState<string | null>(null)
  const terminar = (final: Exclude<Estado, "pendiente" | "guardando">) => {
    setEstado(final)
    try { window.localStorage.setItem(clave(id), final) } catch { /* sin almacenamiento */ }
  }
  return { estado, setEstado, error, setError, terminar }
}

/**
 * Registro que propone el asistente (retardo, omisión o incumplimiento). Nada se guarda hasta
 * Confirmar; se guarda con la misma función que la captura de Incidencias.
 */
export function ConfirmacionRegistro({ propuesta }: { propuesta: AsistenteConfirmacion }) {
  const config = CONFIG[propuesta.tipo]
  const { estado, setEstado, error, setError, terminar } = useEstadoConfirmacion(propuesta.id)

  const describir = (valores: AsistenteConfirmacion["valores"]) => {
    const detalle = config.conMinutos ? formatMinutes(valores.minutos) : tipoLabels(config, valores.tipos).join(", ")
    return detalle ? `${formatCount(valores.cantidad, config)} (${detalle})` : formatCount(valores.cantidad, config)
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

  return (
    <TarjetaConfirmacion icono={ClipboardPen} titulo={TITULO[propuesta.tipo]} estado={estado} error={error} guardadoLabel="Guardado"
      onCancelar={() => terminar("cancelado")} onConfirmar={() => void confirmar()}>
      <p className="text-body-sm text-foreground">
        {nombrePropio(propuesta.nombre)} <span className="text-muted-foreground">· {propuesta.numero}</span>
      </p>
      <p className="text-body-sm text-muted-foreground">{formatoFecha(propuesta.fecha)}</p>
      <p className="text-body-sm text-foreground">
        {propuesta.anterior
          ? <>Ya tenía {describir(propuesta.anterior)}; quedará en <strong className="font-semibold">{describir(propuesta.valores)}</strong>.</>
          : <strong className="font-semibold">{describir(propuesta.valores)}</strong>}
      </p>
    </TarjetaConfirmacion>
  )
}

/**
 * Tarjeta de Kanban que propone el asistente. Se crea solo al pulsar Confirmar, con la misma
 * normalización y validación que el formulario del Kanban.
 */
export function ConfirmacionRecordatorio({ propuesta }: { propuesta: AsistenteRecordatorio }) {
  const { estado, setEstado, error, setError, terminar } = useEstadoConfirmacion(propuesta.id)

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

  const titulo = propuesta.tipo === "recordatorio" ? "Crear recordatorio" : "Crear actividad"

  return (
    <TarjetaConfirmacion icono={CalendarClock} titulo={titulo} estado={estado} error={error} guardadoLabel="Creada en Kanban"
      onCancelar={() => terminar("cancelado")} onConfirmar={() => void confirmar()}>
      <p className="break-words text-label-sm text-foreground">{propuesta.titulo}</p>
      {propuesta.descripcion && <p className="break-words text-body-sm text-muted-foreground">{propuesta.descripcion}</p>}
      <p className="text-body-sm text-muted-foreground">
        {propuesta.fecha_limite ? `Vence ${formatoFecha(propuesta.fecha_limite)}` : "Sin fecha límite"}
        {" · "}Prioridad {etiquetaPrioridad(propuesta.prioridad).toLocaleLowerCase("es-MX")}
      </p>
      <p className="text-body-sm text-muted-foreground">Responsable: {nombrePropio(propuesta.responsable_nombre)}</p>
    </TarjetaConfirmacion>
  )
}

/**
 * Locker que propone el asistente. Se asigna solo al pulsar Confirmar, con la misma función que la
 * página de Lockers: valida que siga libre y libera el anterior de la persona.
 */
export function ConfirmacionLocker({ propuesta }: { propuesta: AsistenteLocker }) {
  const { estado, setEstado, error, setError, terminar } = useEstadoConfirmacion(propuesta.id)

  const confirmar = async () => {
    setEstado("guardando")
    setError(null)
    try {
      await assignEmployeeLocker(propuesta.employee_id, propuesta.locker)
    } catch (cause) {
      setEstado("pendiente")
      setError(cause instanceof Error ? cause.message : "No se pudo asignar el locker.")
      return
    }
    terminar("guardado")
    notify.success(`Locker ${propuesta.locker} asignado`, { description: nombrePropio(propuesta.nombre) ?? undefined })
  }

  return (
    <TarjetaConfirmacion icono={KeyRound} titulo="Asignar locker" estado={estado} error={error} guardadoLabel="Asignado"
      onCancelar={() => terminar("cancelado")} onConfirmar={() => void confirmar()}>
      <p className="text-body-sm text-foreground">
        {nombrePropio(propuesta.nombre)}
        {propuesta.numero_empleado && <span className="text-muted-foreground"> · {propuesta.numero_empleado}</span>}
      </p>
      {propuesta.departamento && <p className="text-body-sm text-muted-foreground">{nombrePropio(propuesta.departamento)}</p>}
      <p className="text-body-sm text-foreground">
        Locker <strong className="font-semibold">{propuesta.locker}</strong>
        {propuesta.anterior && <span className="text-muted-foreground"> · deja libre el {propuesta.anterior}</span>}
      </p>
    </TarjetaConfirmacion>
  )
}

export function ConfirmacionCandidato({ propuesta }: { propuesta: AsistenteCandidato }) {
  const { estado, setEstado, error, setError, terminar } = useEstadoConfirmacion(propuesta.id)
  const { datos } = propuesta

  const confirmar = async () => {
    setEstado("guardando")
    setError(null)
    try {
      await crearCandidato({ ...datos })
    } catch (cause) {
      setEstado("pendiente")
      setError(describeSupabaseError(cause, "No se pudo registrar el candidato."))
      return
    }
    terminar("guardado")
    notify.success("Candidato registrado", { description: nombrePropio(datos.nombre) ?? undefined })
  }

  return (
    <TarjetaConfirmacion icono={UserPlus} titulo="Registrar candidato" estado={estado} error={error} guardadoLabel="Registrado"
      onCancelar={() => terminar("cancelado")} onConfirmar={() => void confirmar()}>
      <p className="text-body-sm text-foreground">
        {nombrePropio(datos.nombre)}
        <span className="text-muted-foreground"> · {formatoTelefono(datos.telefono)}</span>
      </p>
      <p className="text-body-sm text-muted-foreground">{nombrePropio(datos.puesto)} · {nombrePropio(datos.area)}</p>
      <p className="text-body-sm text-foreground">
        Entrevista el <strong className="font-semibold">{formatoFecha(datos.fecha_cita)}</strong>
        <span className="text-muted-foreground"> · {propuesta.reclutador_nombre} · {datos.fuente}</span>
      </p>
    </TarjetaConfirmacion>
  )
}

const TITULO_AUSENCIA: Record<AsistenteAusencia["accion"], string> = { solicitar: "Solicitar", autorizar: "Autorizar", rechazar: "Rechazar" }
const HECHO_AUSENCIA: Record<AsistenteAusencia["accion"], string> = { solicitar: "Solicitud enviada", autorizar: "Solicitud autorizada", rechazar: "Solicitud rechazada" }

export function ConfirmacionAusencia({ propuesta }: { propuesta: AsistenteAusencia }) {
  // Por acción: autorizar y luego rechazar la misma solicitud son tarjetas distintas.
  const { estado, setEstado, error, setError, terminar } = useEstadoConfirmacion(`${propuesta.accion}:${propuesta.id}`)
  const tipo = propuesta.tipo === "vacaciones" ? "vacaciones" : "permiso"

  const confirmar = async () => {
    setEstado("guardando")
    setError(null)
    try {
      if (propuesta.accion === "solicitar") await solicitarAusencia(propuesta.id, propuesta.tipo, propuesta.inicio, propuesta.fin)
      else await revisarAusencia(propuesta.id, propuesta.accion === "autorizar" ? "autorizada" : "rechazada")
    } catch (cause) {
      setEstado("pendiente")
      setError(cause instanceof Error ? cause.message : "No se pudo completar la acción.")
      return
    }
    terminar("guardado")
    notify.success(HECHO_AUSENCIA[propuesta.accion], { description: propuesta.persona ? nombrePropio(propuesta.persona) ?? undefined : undefined })
  }

  return (
    <TarjetaConfirmacion icono={CalendarOff} titulo={`${TITULO_AUSENCIA[propuesta.accion]} ${tipo}`} estado={estado} error={error}
      guardadoLabel={propuesta.accion === "solicitar" ? "Enviada" : propuesta.accion === "autorizar" ? "Autorizada" : "Rechazada"}
      onCancelar={() => terminar("cancelado")} onConfirmar={() => void confirmar()}>
      {propuesta.persona && <p className="text-body-sm text-foreground">{nombrePropio(propuesta.persona)}</p>}
      <p className="text-body-sm text-foreground">
        {propuesta.inicio === propuesta.fin
          ? <>El <strong className="font-semibold">{formatoFecha(propuesta.inicio)}</strong></>
          : <>Del <strong className="font-semibold">{formatoFecha(propuesta.inicio)}</strong> al <strong className="font-semibold">{formatoFecha(propuesta.fin)}</strong></>}
      </p>
      {propuesta.sin_anticipacion && <p className="text-body-sm text-warning-deep">Con menos anticipación de la que pide la política.</p>}
    </TarjetaConfirmacion>
  )
}

export function ConfirmacionEtapa({ propuesta }: { propuesta: AsistenteEtapa }) {
  const { estado, setEstado, error, setError, terminar } = useEstadoConfirmacion(propuesta.id)

  const confirmar = async () => {
    setEstado("guardando")
    setError(null)
    try {
      await cambiarEtapa(propuesta.candidato_id, propuesta.etapa)
    } catch (cause) {
      setEstado("pendiente")
      setError(describeSupabaseError(cause, "No se pudo cambiar la etapa."))
      return
    }
    terminar("guardado")
    notify.success("Etapa actualizada", { description: `${nombrePropio(propuesta.nombre)}: ${propuesta.etapa_label}` })
  }

  return (
    <TarjetaConfirmacion icono={UserCog} titulo="Cambiar etapa" estado={estado} error={error} guardadoLabel="Cambiada"
      onCancelar={() => terminar("cancelado")} onConfirmar={() => void confirmar()}>
      <p className="text-body-sm text-foreground">{nombrePropio(propuesta.nombre)}</p>
      <p className="text-body-sm text-muted-foreground">{nombrePropio(propuesta.puesto)}</p>
      <p className="text-body-sm text-foreground">
        <span className="text-muted-foreground">{propuesta.etapa_actual} → </span>
        <strong className="font-semibold">{propuesta.etapa_label}</strong>
      </p>
    </TarjetaConfirmacion>
  )
}

export function ConfirmacionSeguimientoIngreso({ propuesta }: { propuesta: AsistenteSeguimientoIngreso }) {
  const { estado, setEstado, error, setError, terminar } = useEstadoConfirmacion(propuesta.id)
  const cambios = [
    propuesta.tipo_contrato && { label: "Contrato", antes: propuesta.anterior.tipo_contrato, despues: propuesta.tipo_contrato },
    propuesta.rg_rec_048 && { label: "RG-REC-048", antes: propuesta.anterior.rg_rec_048, despues: propuesta.rg_rec_048 },
  ].filter(Boolean) as { label: string; antes: string; despues: string }[]

  const confirmar = async () => {
    setEstado("guardando")
    setError(null)
    const patch = {
      ...(propuesta.tipo_contrato ? { tipo_contrato: propuesta.tipo_contrato } : {}),
      ...(propuesta.rg_rec_048 ? { rg_rec_048: propuesta.rg_rec_048 } : {}),
      updated_at: new Date().toISOString(),
    }
    const { error: fallo } = await supabase.from("nuevo_ingreso").update(patch).eq("id", propuesta.ingreso_id)
    if (fallo) {
      setEstado("pendiente")
      setError(describeSupabaseError(fallo, "No se pudo guardar el seguimiento."))
      return
    }
    terminar("guardado")
    notify.success("Seguimiento actualizado", { description: `${propuesta.numero} · ${nombrePropio(propuesta.nombre)}` })
  }

  return (
    <TarjetaConfirmacion icono={ClipboardPen} titulo="Seguimiento de ingreso" estado={estado} error={error} guardadoLabel="Guardado"
      onCancelar={() => terminar("cancelado")} onConfirmar={() => void confirmar()}>
      <p className="text-body-sm text-foreground">{`${propuesta.numero} · ${nombrePropio(propuesta.nombre)}`}</p>
      {cambios.map(cambio => (
        <p key={cambio.label} className="text-body-sm text-foreground">
          <span className="text-muted-foreground">{`${cambio.label}: ${cambio.antes} → `}</span>
          <strong className="font-semibold">{cambio.despues}</strong>
        </p>
      ))}
    </TarjetaConfirmacion>
  )
}

const RESPUESTA: Record<AsistenteFormatoRecontratacion["opciones"]["rg"], string> = { SI: "Sí", NO: "No", BLANCO: "En blanco" }

/** Formato de recontratación listo: se imprime las veces que haga falta (no es una confirmación que se cierra). */
export function FormatoRecontratacionChat({ formato }: { formato: AsistenteFormatoRecontratacion }) {
  const { imprimir, preparando, hoja } = useImprimirRecontratacion()
  return (
    <section aria-label="Formato de recontratación" className="mt-2 rounded-md border bg-(--card-surface) p-3">
      <div className="flex items-start gap-2.5">
        <Printer className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-label-sm text-foreground">Formato de recontratación</p>
          <p className="text-body-sm text-foreground">{`${formato.numero} · ${nombrePropio(formato.nombre)}`}</p>
          <p className="text-body-sm text-muted-foreground">
            {`RG-REC-048 entregado: ${RESPUESTA[formato.opciones.rg]} · Autoriza indeterminado: ${RESPUESTA[formato.opciones.autoriza]}`}
          </p>
        </div>
      </div>
      <div className="mt-3 flex justify-end">
        <Button type="button" size="sm" loading={preparando} onClick={() => void imprimir(formato.ingreso_id, formato.opciones)}>
          <Printer aria-hidden="true" />
          Imprimir
        </Button>
      </div>
      {hoja}
    </section>
  )
}

export function ConfirmacionMovimientoKanban({ propuesta }: { propuesta: AsistenteMovimientoKanban }) {
  const { estado, setEstado, error, setError, terminar } = useEstadoConfirmacion(propuesta.id)

  const confirmar = async () => {
    setEstado("guardando")
    setError(null)
    const patch: Record<string, unknown> = {}
    if (propuesta.estado) patch.estado = propuesta.estado
    if (propuesta.prioridad) patch.prioridad = propuesta.prioridad
    if (propuesta.fecha_limite) patch.fecha_limite = propuesta.fecha_limite
    const { error: dbError } = await supabase.from("kanban_tarjetas").update(patch).eq("id", propuesta.tarjeta_id)
    if (dbError) {
      setEstado("pendiente")
      setError(describeSupabaseError(dbError, "No se pudo actualizar la tarjeta."))
      return
    }
    terminar("guardado")
    notify.success("Tarjeta actualizada", { description: propuesta.titulo })
  }

  return (
    <TarjetaConfirmacion icono={MoveRight} titulo="Actualizar tarjeta Kanban" estado={estado} error={error} guardadoLabel="Actualizada"
      onCancelar={() => terminar("cancelado")} onConfirmar={() => void confirmar()}>
      <p className="text-body-sm font-medium text-foreground">{propuesta.titulo}</p>
      <ul className="space-y-0.5 text-body-sm text-muted-foreground">
        {propuesta.resumen_cambios.map(linea => <li key={linea}>{linea}</li>)}
      </ul>
    </TarjetaConfirmacion>
  )
}

export function ConfirmacionCursoEmpleado({ propuesta }: { propuesta: AsistenteCursoEmpleado }) {
  const { estado, setEstado, error, setError, terminar } = useEstadoConfirmacion(propuesta.id)

  const confirmar = async () => {
    setEstado("guardando")
    setError(null)
    const { error: dbError } = propuesta.registro_id
      ? await supabase
          .from("employee_courses")
          .update({ calificacion: propuesta.calificacion, fecha_aplicacion: propuesta.fecha })
          .eq("id", propuesta.registro_id)
      : await supabase.from("employee_courses").insert({
          employee_id: propuesta.employee_id,
          course_id: propuesta.course_id,
          raw_course_name: propuesta.curso_nombre,
          calificacion: propuesta.calificacion,
          fecha_aplicacion: propuesta.fecha,
        })
    if (dbError) {
      setEstado("pendiente")
      setError(describeSupabaseError(dbError, "No se pudo registrar el curso."))
      return
    }
    terminar("guardado")
    notify.success("Curso registrado", { description: `${nombrePropio(propuesta.nombre)} · ${propuesta.curso_nombre}` })
  }

  return (
    <TarjetaConfirmacion icono={GraduationCap} titulo={propuesta.registro_id ? "Actualizar curso" : "Registrar curso"} estado={estado} error={error} guardadoLabel="Guardado"
      onCancelar={() => terminar("cancelado")} onConfirmar={() => void confirmar()}>
      <p className="text-body-sm text-foreground">
        {nombrePropio(propuesta.nombre)}{propuesta.numero ? <span className="text-muted-foreground"> · #{propuesta.numero}</span> : null}
      </p>
      <p className="text-body-sm text-muted-foreground">{propuesta.curso_nombre} · {formatoFecha(propuesta.fecha)}</p>
      <p className="text-body-sm text-foreground">
        {propuesta.calificacion_anterior != null
          ? <>Antes {propuesta.calificacion_anterior}; quedará en <strong className="font-semibold">{propuesta.calificacion}</strong>.</>
          : <>Calificación: <strong className="font-semibold">{propuesta.calificacion}</strong></>}
      </p>
    </TarjetaConfirmacion>
  )
}
