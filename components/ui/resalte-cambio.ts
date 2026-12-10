"use client"

import { useState } from "react"

/**
 * Clase que resalta un momento un dato cuando cambia después de mostrarse: las pantallas enseñan
 * lo último leído y se actualizan en segundo plano, y así se nota qué cambió. `undefined` es "aún
 * no hay dato" (cargando): pasar de ahí a un valor no resalta. Alterna dos nombres de animación
 * (globals.css) para que un segundo cambio la reinicie.
 */
export function useResalteCambio(valor: unknown): string | undefined {
  const [previo, setPrevio] = useState(valor)
  const [veces, setVeces] = useState(0)
  if (!Object.is(previo, valor)) {
    setPrevio(valor)
    if (previo !== undefined && valor !== undefined) setVeces(veces + 1)
  }
  return veces === 0 ? undefined : veces % 2 ? "dato-cambio-a" : "dato-cambio-b"
}
