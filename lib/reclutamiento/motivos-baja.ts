"use client"

import { useEffect, useState } from "react"
import { supabase } from "@/lib/supabase/client"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { fetchAllRows } from "@/lib/supabase/fetchAll"

/** Motivo del catálogo de bajas (tabla motivos_baja); el tipo es su grupo (Renuncia, Bajas involuntarias…). */
export interface MotivoBaja {
  id: string
  tipo: string
  motivo: string
  orden: number
  activo: boolean
}

export type DatosMotivoBaja = Omit<MotivoBaja, "id" | "orden">

/** Tipos en el orden del catálogo, cada uno con sus motivos en orden. */
export function porTipo(motivos: readonly MotivoBaja[]): [string, MotivoBaja[]][] {
  const grupos = new Map<string, MotivoBaja[]>()
  for (const m of [...motivos].sort((a, b) => a.orden - b.orden)) grupos.set(m.tipo, [...(grupos.get(m.tipo) ?? []), m])
  return [...grupos]
}

// Una lectura por sesión del navegador; Catálogos la renueva al guardar.
let enCurso: Promise<MotivoBaja[]> | null = null

export function cargarMotivosBaja(): Promise<MotivoBaja[]> {
  enCurso ??= (async () => {
    const { data, error } = await supabase.from("motivos_baja").select("id, tipo, motivo, orden, activo").order("orden")
    if (error) {
      enCurso = null
      throw error
    }
    return (data ?? []) as MotivoBaja[]
  })()
  return enCurso
}

/** Catálogo completo (activos e inactivos); null mientras carga, vacío si no se pudo leer. */
export function useMotivosBaja() {
  const [motivos, setMotivos] = useState<MotivoBaja[] | null>(null)
  useEffect(() => {
    let activo = true
    cargarMotivosBaja()
      .then(lista => { if (activo) setMotivos(lista) })
      .catch(error => {
        console.error("No se pudo cargar el catálogo de motivos de baja:", error)
        if (activo) setMotivos([])
      })
    return () => { activo = false }
  }, [])
  return motivos
}

/** Alta (sin id, al final del catálogo) o cambio, solo dev. Devuelve el error para mostrarlo. */
export async function guardarMotivoBaja(id: string | null, datos: DatosMotivoBaja, orden: number): Promise<string | null> {
  const fila = { tipo: datos.tipo.trim().replace(/\s+/g, " "), motivo: datos.motivo.trim().replace(/\s+/g, " "), activo: datos.activo }
  if (!fila.tipo) return "Escribe el tipo de baja"
  if (!fila.motivo) return "Escribe el motivo"
  const { data, error } = id
    ? await supabase.from("motivos_baja").update(fila).eq("id", id).select("id")
    : await supabase.from("motivos_baja").insert({ ...fila, orden }).select("id")
  if (error) return error.code === "23505" ? "Ese motivo ya existe en ese tipo" : describeSupabaseError(error, "No se pudo guardar el motivo")
  if (!data?.length) return "Tu cuenta no puede editar el catálogo"
  enCurso = null
  return null
}

// ─── Página Motivos de baja ───────────────────────────────────────

/** Baja registrada (tabla bajas) con su clasificación. */
export interface BajaConMotivo {
  id: string
  numero: string | null
  nombre: string
  fecha_baja: string
  tipo_baja: string | null
  motivo_baja_id: string | null
  /** Detalle libre. */
  motivo: string | null
}

export const SIN_CLASIFICAR = "Sin clasificar"

export function cargarBajasConMotivo(): Promise<BajaConMotivo[]> {
  return fetchAllRows<BajaConMotivo>("bajas", "id, numero, nombre, fecha_baja, tipo_baja, motivo_baja_id, motivo")
}

export const tipoDeBaja = (baja: BajaConMotivo) => baja.tipo_baja?.trim() || SIN_CLASIFICAR

/** Bajas por tipo con su porcentaje, de la más frecuente a la menos. */
export function distribucionPorTipo(bajas: readonly BajaConMotivo[]): { tipo: string; total: number; porcentaje: number }[] {
  const cuenta = new Map<string, number>()
  for (const b of bajas) cuenta.set(tipoDeBaja(b), (cuenta.get(tipoDeBaja(b)) ?? 0) + 1)
  return [...cuenta].map(([tipo, total]) => ({ tipo, total, porcentaje: bajas.length ? Math.round((total / bajas.length) * 100) : 0 }))
    .sort((a, b) => b.total - a.total || a.tipo.localeCompare(b.tipo, "es"))
}

/**
 * Bajas por mes ("AAAA-MM") en orden y, con dos meses o más, la tendencia lineal (mínimos
 * cuadrados, sin bajar de 0), como la gráfica de rys.
 */
export function bajasPorMes(bajas: readonly BajaConMotivo[]): { mes: string; total: number; tendencia: number | null }[] {
  const cuenta = new Map<string, number>()
  for (const b of bajas) cuenta.set(b.fecha_baja.slice(0, 7), (cuenta.get(b.fecha_baja.slice(0, 7)) ?? 0) + 1)
  const meses = [...cuenta].sort(([a], [b]) => a.localeCompare(b)).map(([mes, total]) => ({
    mes, total, x: Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5, 7)),
  }))
  if (meses.length < 2) return meses.map(({ mes, total }) => ({ mes, total, tendencia: null }))
  const mediaX = meses.reduce((s, m) => s + m.x, 0) / meses.length
  const mediaY = meses.reduce((s, m) => s + m.total, 0) / meses.length
  const pendiente = meses.reduce((s, m) => s + (m.x - mediaX) * (m.total - mediaY), 0) / meses.reduce((s, m) => s + (m.x - mediaX) ** 2, 0)
  return meses.map(({ mes, total, x }) => ({ mes, total, tendencia: Number(Math.max(0, mediaY + pendiente * (x - mediaX)).toFixed(1)) }))
}
