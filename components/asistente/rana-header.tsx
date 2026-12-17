"use client"

import { useEffect, useState } from "react"
import { FrogMascotLazy } from "@/components/ui/ai-agent-mascot-lazy"
import { cn } from "@/lib/utils"
import { IconoRana } from "./icono-rana"

/**
 * Rana 3D del botón Pregúntale. three.js pesa, así que se carga cuando el navegador queda libre
 * y mientras tanto se ve el ícono, en el mismo espacio para que el botón no cambie de ancho.
 */
export function RanaHeader({ activa, mini = false }: {
  activa: boolean
  /** 24px en vez de 28px: barra superior, a la medida del avatar de Cuenta. */
  mini?: boolean
}) {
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
    <i aria-hidden="true" className={cn("pointer-events-none flex shrink-0 items-center justify-center not-italic", mini ? "size-6" : "size-7")}>
      {lista ? <FrogMascotLazy state={activa ? "done" : "idle"} tamano={mini ? "mini" : "chica"} showTag={false} followPointer /> : <IconoRana />}
    </i>
  )
}
