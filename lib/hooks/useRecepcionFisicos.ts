"use client"

import { useEffect, useState } from "react"
import { supabase } from "@/lib/supabase/client"
import { leerRecepcionFisicos, type RecepcionFisicos } from "@/lib/desempeno/ventana-entrega"

// Una lectura por sesión del navegador; Parámetros la olvida al guardar.
let enCurso: Promise<RecepcionFisicos> | null = null
let leida: RecepcionFisicos | null = null

export function cargarRecepcionFisicos(): Promise<RecepcionFisicos> {
  enCurso ??= leerRecepcionFisicos(supabase).then(
    valor => (leida = valor),
    err => {
      enCurso = null
      throw err
    },
  )
  return enCurso
}

export function olvidarRecepcionFisicos() {
  enCurso = null
  leida = null
}

/** Fechas de recepción de físicos; null mientras cargan. */
export function useRecepcionFisicos(): RecepcionFisicos | null {
  const [recepcion, setRecepcion] = useState(leida)
  useEffect(() => {
    let activo = true
    cargarRecepcionFisicos()
      .then(valor => { if (activo) setRecepcion(valor) })
      .catch(err => console.error("No se pudieron cargar las fechas de recepción de físicos:", err))
    return () => { activo = false }
  }, [])
  return recepcion
}
