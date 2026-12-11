"use client"

import { useEffect } from "react"

/**
 * Lo que la persona tiene abierto en pantalla (mes, área, día, candidato, filtros), para que el
 * asistente entienda "este mes" o "aquí". Cada vista publica sus datos con `useContextoAsistente`
 * mientras está montada; el chat los envía con cada pregunta (`contextoPantalla`).
 */
const publicados = new Map<string, Record<string, string | null | undefined>>()

/** Publica `datos` bajo `clave` mientras la vista esté montada; se quita al salir. */
export function useContextoAsistente(clave: string, datos: Record<string, string | null | undefined>) {
  const firma = JSON.stringify(datos)
  useEffect(() => {
    publicados.set(clave, JSON.parse(firma) as Record<string, string | null | undefined>)
    return () => { publicados.delete(clave) }
  }, [clave, firma])
}

/** Todo lo publicado, en líneas "Etiqueta: valor" (sin vacíos). Máximo 12 para no inflar la pregunta. */
export function contextoPantalla(): string[] {
  return [...publicados.values()]
    .flatMap(datos => Object.entries(datos))
    .filter((entrada): entrada is [string, string] => Boolean(entrada[1]?.trim()))
    .map(([etiqueta, valor]) => `${etiqueta}: ${valor.trim()}`.slice(0, 160))
    .slice(0, 12)
}
