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
  /** Vacaciones: días que se descuentan del saldo (se recalcula al autorizar). null en permisos. */
  dias_descontados: number | null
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

/** Vacaciones con menos de `dias` de anticipación (parametros_reclutamiento.dias_anticipacion). */
export const requiereExcepcion = (borrador: BorradorAusencia, hoy: string, dias: number) =>
  borrador.tipo === "vacaciones" && Boolean(borrador.inicio) && borrador.inicio < sumarDias(hoy, dias)

export const etiquetaTipo = (tipo: TipoAusencia) => TIPOS_AUSENCIA.find(t => t.value === tipo)?.label ?? tipo
