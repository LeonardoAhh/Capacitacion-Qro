import { supabase } from "@/lib/supabase/client"

/**
 * Vacaciones: días a descontar y saldo. Todo se calcula en la base (202612160900_vacaciones_saldo.sql)
 * con el turno del empleado, los festivos y la regla del sábado; aquí solo se pide y se muestra.
 */
export interface ResumenVacaciones {
  descontar: number
  /** Festivos dentro de las fechas que no se descuentan. */
  festivos: number
  /** Sábado que sigue a miércoles–viernes pedidos: libre y sin descontar. */
  sabado_libre: string | null
  /** null: dev aún no captura el saldo. */
  saldo: number | null
  por_autorizar: number
}

export interface SaldoVacaciones {
  numero_empleado: string | null
  saldo?: number | null
  por_autorizar?: number
}

/** Los avisos de la base (cuenta sin vincular, turno sin días…) ya vienen redactados para la persona. */
function mensaje(error: { code?: string; message: string }, generico: string): Error {
  if (error.code === "42501" || error.code === "22023" || error.code === "23505") return new Error(error.message)
  return new Error(generico)
}

export async function resumenVacaciones(inicio: string, fin: string): Promise<ResumenVacaciones> {
  const { data, error } = await supabase.rpc("resumen_vacaciones", { p_inicio: inicio, p_fin: fin })
  if (error) throw mensaje(error, "No se pudieron calcular los días")
  return data as ResumenVacaciones
}

export async function saldoVacacionesDe(usuario: string): Promise<SaldoVacaciones> {
  const { data, error } = await supabase.rpc("saldo_vacaciones_de", { p_usuario: usuario })
  if (error) throw mensaje(error, "No se pudo leer el saldo de vacaciones")
  return data as SaldoVacaciones
}

/** Solo dev: liga la cuenta con su número (null lo quita) y, si se da, captura su saldo a hoy. */
export async function vincularEmpleado(usuario: string, numero: string | null, dias: number | null): Promise<void> {
  const { error } = await supabase.rpc("vincular_empleado", { p_usuario: usuario, p_numero: numero, p_dias: dias })
  if (error) throw mensaje(error, "No se pudo vincular la cuenta")
}

/** Saldos capturados (solo dev los lee), por número de empleado. */
export async function saldosCapturados(): Promise<Map<string, { dias: number; al: string }>> {
  const { data, error } = await supabase.from("vacaciones_saldos").select("numero_empleado, dias, al")
  if (error) throw error
  return new Map((data ?? []).map(fila => [fila.numero_empleado as string, { dias: fila.dias as number, al: fila.al as string }]))
}

export const textoDias = (n: number) => `${n} ${n === 1 ? "día" : "días"}`
