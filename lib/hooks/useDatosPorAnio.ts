"use client"

import { useEffect, useState } from "react"
import { describeSupabaseError } from "@/lib/supabase/errors"

/**
 * Consulta los datos del año elegido cada vez que cambia. Mientras llega la
 * respuesta del año nuevo, `datos` es null: nunca se muestran los de otro año.
 */
export function useDatosPorAnio<T>(anio: number, cargar: (anio: number) => Promise<T>, mensajeError: string) {
  const [resultado, setResultado] = useState<{ anio: number; datos: T } | null>(null)
  const [error, setError] = useState<{ anio: number; mensaje: string } | null>(null)

  useEffect(() => {
    let active = true
    cargar(anio).then(datos => {
      if (active) setResultado({ anio, datos })
    }).catch(cause => {
      if (active) setError({ anio, mensaje: describeSupabaseError(cause, mensajeError) })
    })
    return () => { active = false }
  }, [anio, cargar, mensajeError])

  return {
    datos: resultado?.anio === anio ? resultado.datos : null,
    error: error?.anio === anio ? error.mensaje : null,
  }
}
