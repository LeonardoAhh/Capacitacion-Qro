import { useEffect, useState } from "react"
import { supabase } from "@/lib/supabase/client"

/**
 * Lo último que leyó cada pantalla de Reclutamiento, por clave. Al volver a una pantalla, su estado
 * arranca con esto (sin esqueleto) y la pantalla vuelve a leer en segundo plano, como las cachés de
 * Promociones e Historial de exámenes. Se borra al cerrar sesión.
 */
const memoria = new Map<string, unknown>()
let escuchando = false

function borrarAlSalir() {
  if (escuchando || typeof window === "undefined") return
  escuchando = true
  supabase.auth.onAuthStateChange(evento => { if (evento === "SIGNED_OUT") memoria.clear() })
}

/** Lo último guardado con esta clave, o null. */
export function recordado<T>(clave: string): T | null {
  borrarAlSalir()
  return (memoria.get(clave) as T | undefined) ?? null
}

/** Guarda y devuelve el valor, para escribirlo en una línea: setDatos(recordar(clave, await leer())). */
export function recordar<T>(clave: string, valor: T): T {
  borrarAlSalir()
  memoria.set(clave, valor)
  return valor
}

/** useState que se recuerda al salir y volver a la pantalla: filtros, búsqueda, página. */
export function useRecordado<T>(clave: string, inicial: T) {
  const [valor, setValor] = useState<T>(() => recordado<T>(clave) ?? inicial)
  useEffect(() => { recordar(clave, valor) }, [clave, valor])
  return [valor, setValor] as const
}
