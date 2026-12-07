"use client"

import { useCallback, useEffect, useState } from "react"
import { supabase } from "@/lib/supabase/client"
import { describeSupabaseError } from "@/lib/supabase/errors"

/**
 * Firmas en pantalla de una evaluación de desempeño (tabla desempeno_firmas). Conviven con el
 * formato impreso: si una evaluación no tiene firmas, se firma en papel como siempre.
 */
export type RolFirma = "evaluador" | "evaluado" | "rh"

export interface FirmaDesempeno {
  evaluacion_id: string
  rol: RolFirma
  nombre: string
  /** Trazo como SVG (SignaturePad). */
  firma: string
  created_at: string
}

export type FirmasPorRol = Partial<Record<RolFirma, FirmaDesempeno>>

const COLUMNAS = "evaluacion_id, rol, nombre, firma, created_at"

/** Evaluador y evaluado firmaron: la evaluación queda cerrada. */
export const estaFirmada = (firmas: FirmasPorRol) => Boolean(firmas.evaluador && firmas.evaluado)

export function porRol(firmas: readonly FirmaDesempeno[]): FirmasPorRol {
  return Object.fromEntries(firmas.map(firma => [firma.rol, firma]))
}

/** Firmas de varias evaluaciones, agrupadas por evaluación. */
export async function cargarFirmas(evaluacionIds: readonly string[]): Promise<Map<string, FirmasPorRol>> {
  const mapa = new Map<string, FirmasPorRol>()
  if (evaluacionIds.length === 0) return mapa
  const { data, error } = await supabase.from("desempeno_firmas").select(COLUMNAS).in("evaluacion_id", [...evaluacionIds])
  if (error) throw new Error(describeSupabaseError(error, "No se pudieron leer las firmas"))
  for (const firma of (data ?? []) as FirmaDesempeno[]) {
    mapa.set(firma.evaluacion_id, { ...mapa.get(firma.evaluacion_id), [firma.rol]: firma })
  }
  return mapa
}

export async function guardarFirmas(evaluacionId: string, firmas: { rol: RolFirma; nombre: string; firma: string }[]) {
  const { error } = await supabase.from("desempeno_firmas").insert(firmas.map(firma => ({ ...firma, evaluacion_id: evaluacionId })))
  if (error) throw new Error(describeSupabaseError(error, "No se pudieron guardar las firmas"))
}

/** Quita todas las firmas (también la de RH) para poder corregir la evaluación. */
export async function quitarFirmas(evaluacionId: string) {
  const { error } = await supabase.from("desempeno_firmas").delete().eq("evaluacion_id", evaluacionId)
  if (error) throw new Error(describeSupabaseError(error, "No se pudieron quitar las firmas"))
}

/**
 * Firmas de una evaluación abierta. Si la tabla aún no existe o falla la lectura, queda sin
 * firmas: el formato impreso sigue funcionando igual.
 */
export function useFirmasEvaluacion(evaluacionId: string | null) {
  const [firmas, setFirmas] = useState<FirmasPorRol>({})
  const [version, setVersion] = useState(0)

  useEffect(() => {
    if (!evaluacionId) return
    let activo = true
    cargarFirmas([evaluacionId])
      .then(mapa => { if (activo) setFirmas(mapa.get(evaluacionId) ?? {}) })
      .catch(cause => { console.error(cause); if (activo) setFirmas({}) })
    return () => { activo = false }
  }, [evaluacionId, version])

  const recargar = useCallback(() => setVersion(actual => actual + 1), [])
  return { firmas: evaluacionId ? firmas : {}, recargar }
}

/** Firmas de varias evaluaciones (p. ej. Cumplimiento). Si la lectura falla, quedan sin firmas. */
export function useFirmasDe(evaluacionIds: readonly string[]) {
  const [firmas, setFirmas] = useState<Map<string, FirmasPorRol>>(() => new Map())
  const [version, setVersion] = useState(0)
  // Clave estable: la lista llega nueva en cada render aunque no cambie.
  const clave = [...evaluacionIds].sort().join(",")

  useEffect(() => {
    let activo = true
    cargarFirmas(clave ? clave.split(",") : [])
      .then(mapa => { if (activo) setFirmas(mapa) })
      .catch(cause => { console.error(cause); if (activo) setFirmas(new Map()) })
    return () => { activo = false }
  }, [clave, version])

  const recargar = useCallback(() => setVersion(actual => actual + 1), [])
  return { firmas, recargar }
}
