"use client"

import { useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * Contenedor cuyo alto sigue al de su contenido con una transición suave (globals.css,
 * `.auto-height`): al cambiar de paso en un asistente, el modal crece o se encoge en lugar
 * de saltar. El primer alto se toma sin animar. Deja 4px de margen interno para que los
 * anillos de foco de los campos no se recorten; ese margen sale del relleno del contenedor, así
 * que sin relleno (contenido de borde a borde) va `ringMargin={false}` o desbordaría 4px.
 */
export function AutoHeight({ children, className, ringMargin = true }: {
  children: ReactNode
  /** Disposición del contenido (p. ej. "grid gap-5"). */
  className?: string
  /** Margen de 4px para los anillos de foco; apagar cuando el contenedor no tiene relleno. */
  ringMargin?: boolean
}) {
  const innerRef = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<number>()

  useLayoutEffect(() => {
    const inner = innerRef.current
    if (!inner) return
    const observer = new ResizeObserver(() => setHeight(inner.offsetHeight))
    observer.observe(inner)
    return () => observer.disconnect()
  }, [])

  return (
    <div className={cn("auto-height overflow-hidden", ringMargin && "-m-1")} style={{ height }}>
      <div ref={innerRef} className={cn(ringMargin && "p-1", className)}>{children}</div>
    </div>
  )
}
