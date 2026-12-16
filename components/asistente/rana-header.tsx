"use client"

import { useEffect, useState } from "react"
import { FrogMascotLazy } from "@/components/ui/ai-agent-mascot-lazy"
import { IconoRana } from "./icono-rana"

/**
 * Rana 3D del botón Pregúntale. three.js pesa, así que se carga cuando el navegador queda libre
 * y mientras tanto se ve el ícono, en el mismo espacio para que el botón no cambie de ancho.
 */
export function RanaHeader({ activa }: { activa: boolean }) {
  const [lista, setLista] = useState(false)
  useEffect(() => {
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(() => setLista(true), { timeout: 3000 })
      return () => window.cancelIdleCallback(id)
    }
    const id = window.setTimeout(() => setLista(true), 1500)
    return () => window.clearTimeout(id)
  }, [])

  return (
    // <i> y no <span>: el botón esconde sus <span> directos (la etiqueta) debajo de lg.
    <i aria-hidden="true" className="pointer-events-none flex size-7 shrink-0 items-center justify-center not-italic">
      {lista ? <FrogMascotLazy state={activa ? "done" : "idle"} tamano="chica" showTag={false} followPointer /> : <IconoRana />}
    </i>
  )
}
