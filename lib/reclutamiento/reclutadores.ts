"use client"

import { useEffect, useState } from "react"
import { supabase } from "@/lib/supabase/client"
import { describeSupabaseError } from "@/lib/supabase/errors"

export interface Reclutador {
  id: string
  nombre: string
  nombre_corto: string
  en_metricas: boolean
  activo: boolean
}

// Una lectura por sesión del navegador: el catálogo cambia poco (se edita por SQL).
let enCurso: Promise<Reclutador[]> | null = null

export function cargarReclutadores(): Promise<Reclutador[]> {
  enCurso ??= (async () => {
    const { data, error } = await supabase.from("reclutadores")
      .select("id, nombre, nombre_corto, en_metricas, activo").order("nombre_corto")
    if (error) {
      enCurso = null
      throw error
    }
    return (data ?? []) as Reclutador[]
  })()
  return enCurso
}

/** Catálogo de reclutadores (todos, activos e inactivos); null mientras carga. */
export function useReclutadores() {
  const [reclutadores, setReclutadores] = useState<Reclutador[] | null>(null)
  useEffect(() => {
    let activo = true
    cargarReclutadores()
      .then(lista => { if (activo) setReclutadores(lista) })
      .catch(error => {
        console.error("No se pudieron cargar los reclutadores:", error)
        if (activo) setReclutadores([])
      })
    return () => { activo = false }
  }, [])
  return reclutadores
}

// ─── Catálogos › Reclutadores (solo dev) ─────────────────────────

export interface ReclutadorAdmin extends Reclutador {
  /** Cómo aparece en el pase de entrevista; null = "Lic." con su primer nombre y apellido. */
  nombre_pase: string | null
}

export type DatosReclutador = Omit<ReclutadorAdmin, "id">

/** Todos, con el nombre del pase. */
export async function listarReclutadoresAdmin(): Promise<ReclutadorAdmin[]> {
  const { data, error } = await supabase.from("reclutadores")
    .select("id, nombre, nombre_corto, en_metricas, activo, nombre_pase").order("nombre")
  if (error) throw error
  return (data ?? []) as ReclutadorAdmin[]
}

/** Alta (sin id) o cambio; la siguiente lectura del catálogo ya trae lo guardado. */
export async function guardarReclutador(id: string | null, datos: DatosReclutador): Promise<{ error: string | null }> {
  const fila = {
    nombre: datos.nombre.trim().replace(/\s+/g, " ").toLocaleUpperCase("es-MX"),
    nombre_corto: datos.nombre_corto.trim().replace(/\s+/g, " "),
    nombre_pase: datos.nombre_pase?.trim().replace(/\s+/g, " ") || null,
    en_metricas: datos.en_metricas,
    activo: datos.activo,
  }
  if (!fila.nombre) return { error: "Escribe el nombre completo" }
  if (!fila.nombre_corto) return { error: "Escribe el nombre corto" }
  const { data, error } = id
    ? await supabase.from("reclutadores").update(fila).eq("id", id).select("id")
    : await supabase.from("reclutadores").insert(fila).select("id")
  if (error) {
    return { error: error.code === "23505" ? "Ya existe un reclutador con ese nombre" : describeSupabaseError(error, "No se pudo guardar el reclutador") }
  }
  if (!data?.length) return { error: "Tu cuenta no puede editar reclutadores" }
  enCurso = null
  return { error: null }
}
