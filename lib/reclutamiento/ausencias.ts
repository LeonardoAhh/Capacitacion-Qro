/**
 * Ausencias (Reclutamiento), traídas de rys: reglas de la solicitud y textos de la política.
 * Las mismas reglas las aplica la base en solicitar_ausencia() (202612091700_ausencias.sql).
 */
import { sumarDias } from "@/lib/fechas"

export type TipoAusencia = "vacaciones" | "permiso"
export type EstadoAusencia = "pendiente" | "autorizada" | "rechazada"

export const TIPOS_AUSENCIA = [
  { value: "vacaciones", label: "Vacaciones" },
  { value: "permiso", label: "Permiso" },
] as const satisfies readonly { value: TipoAusencia; label: string }[]

export const ESTADO_AUSENCIA: Record<EstadoAusencia, { label: string; tono: "warning" | "success" | "destructive" }> = {
  pendiente: { label: "Pendiente", tono: "warning" },
  autorizada: { label: "Autorizada", tono: "success" },
  rechazada: { label: "Rechazada", tono: "destructive" },
}

/** Días naturales de anticipación para vacaciones; con menos, la solicitud es una excepción. */
export const DIAS_ANTICIPACION = 14

/** Política que se muestra al solicitar (textos de rys). */
export const POLITICA_AUSENCIAS = [
  `Solicita vacaciones con al menos ${DIAS_ANTICIPACION} días naturales de anticipación.`,
  "El primer periodo vacacional debe ser de al menos 6 días continuos.",
  "No se permiten fechas pasadas ni canjear faltas por vacaciones.",
  "Con menos anticipación necesitas autorización del jefe de área, buen desempeño y ninguna falta injustificada en los últimos 30 días.",
  "Antes de ausentarte, deja tus pendientes y el estatus de procesos, vacantes y entrevistas.",
] as const

export interface Ausencia {
  id: string
  solicitante_id: string
  solicitante_nombre: string
  tipo: TipoAusencia
  inicio: string
  fin: string
  solicitada_en: string
  requiere_excepcion: boolean
  estado: EstadoAusencia
  revisada_en: string | null
}

export interface BorradorAusencia {
  tipo: TipoAusencia | ""
  inicio: string
  fin: string
}

/** Mensaje del primer problema del borrador, o null si se puede enviar. */
export function validarAusencia(borrador: BorradorAusencia, hoy: string): string | null {
  if (!borrador.tipo) return "Elige Vacaciones o Permiso"
  if (!borrador.inicio || !borrador.fin) return "Escribe las fechas de inicio y fin"
  if (borrador.inicio < hoy) return "La fecha de inicio no puede ser anterior a hoy"
  if (borrador.fin < borrador.inicio) return "La fecha final debe ser igual o posterior a la inicial"
  return null
}

export const requiereExcepcion = (borrador: BorradorAusencia, hoy: string) =>
  borrador.tipo === "vacaciones" && Boolean(borrador.inicio) && borrador.inicio < sumarDias(hoy, DIAS_ANTICIPACION)

export const etiquetaTipo = (tipo: TipoAusencia) => TIPOS_AUSENCIA.find(t => t.value === tipo)?.label ?? tipo
