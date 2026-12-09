"use client"

import { useEffect, useState } from "react"
import { supabase } from "@/lib/supabase/client"

/** Clave de horario con su turno oficial (nombre) y días; `turno` es el del camión. */
interface ClaveHorario {
  clave: string
  turno: string
  nombre?: string | null
  descripcion?: string | null
}

interface RutaConParadas {
  nombre: string
  paradas: { colonia: string; referencia: string }[]
}

interface CatalogoTransporte {
  rutas: RutaConParadas[]
  claves: ClaveHorario[]
}

/** "1" → "001", como las da RH. */
const claveVisible = (clave: string) => clave.padStart(3, "0")

export const etiquetaClave = (c: ClaveHorario) =>
  [claveVisible(c.clave), `Turno ${c.nombre ?? c.turno}`, c.descripcion].filter(Boolean).join(" · ")

// Una lectura por sesión del navegador: el catálogo de rutas cambia poco (se edita por SQL).
let enCurso: Promise<CatalogoTransporte> | null = null

function cargarCatalogoTransporte(): Promise<CatalogoTransporte> {
  enCurso ??= (async () => {
    const [rutas, paradas, claves] = await Promise.all([
      supabase.from("rutas_transporte").select("id, nombre, orden").order("orden"),
      supabase.from("rutas_itinerario").select("ruta_id, orden, colonia, referencia").order("orden"),
      // Con * para no fallar si aún no se corre la migración que agrega nombre y descripción.
      supabase.from("claves_horario").select("*"),
    ])
    const error = rutas.error ?? paradas.error ?? claves.error
    if (error) {
      enCurso = null
      throw error
    }
    return {
      rutas: (rutas.data ?? []).map(r => ({
        nombre: r.nombre,
        paradas: (paradas.data ?? []).filter(p => p.ruta_id === r.id).map(p => ({ colonia: p.colonia, referencia: p.referencia })),
      })),
      claves: ((claves.data ?? []) as ClaveHorario[]).sort((a, b) => Number(a.clave) - Number(b.clave)),
    }
  })()
  return enCurso
}

/** Catálogo de rutas, paradas y claves de horario; null mientras carga (vacío si no se pudo leer). */
export function useCatalogoTransporte() {
  const [catalogo, setCatalogo] = useState<CatalogoTransporte | null>(null)
  useEffect(() => {
    let activo = true
    cargarCatalogoTransporte()
      .then(datos => { if (activo) setCatalogo(datos) })
      .catch(error => {
        console.error("No se pudo cargar el catálogo de rutas:", error)
        if (activo) setCatalogo({ rutas: [], claves: [] })
      })
    return () => { activo = false }
  }, [])
  return catalogo
}
