"use client"

import { useCallback, useEffect, useState } from "react"
import { cn } from "@/lib/utils"
import { Pista } from "@/components/ui/tooltip"

interface TruncatedTextProps {
  children: string
  /** Se invoca solo cuando el texto no cabe en las líneas visibles. */
  onExpand: () => void
  /** Nombre accesible del botón, p. ej. "Ver motivo completo". */
  expandLabel: string
  /** Líneas visibles antes de recortar (por defecto 3). */
  lines?: 2 | 3
  className?: string
}

// Clases estáticas para que Tailwind las genere.
const LINE_CLAMP = { 2: "line-clamp-2", 3: "line-clamp-3" } as const

/**
 * Texto recortado a `lines` líneas. Si no cabe, encima del texto aparece un botón del mismo tamaño
 * que abre el contenido completo; si cabe, se queda como texto plano. El texto medido es siempre el
 * mismo elemento: cambiarlo por un botón obligaría a medir de nuevo y, en el límite, a alternar sin fin.
 */
export function TruncatedText({ children, onExpand, expandLabel, lines = 3, className }: TruncatedTextProps) {
  const [node, setNode] = useState<HTMLElement | null>(null)
  const [truncated, setTruncated] = useState(false)
  const ref = useCallback((element: HTMLElement | null) => setNode(element), [])

  useEffect(() => {
    if (!node) return
    const measure = () => setTruncated(node.scrollHeight > node.clientHeight + 1)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [node, children])

  return (
    // `relative` contiene el botón y el texto sr-only dentro del recorte.
    <div className="group/truncated relative">
      <p ref={ref} className={cn(
        "break-words text-left decoration-muted-foreground/60 underline-offset-4",
        LINE_CLAMP[lines],
        truncated && "group-hover/truncated:underline",
        className,
      )}>
        {children}
      </p>
      {truncated && (
        <Pista texto={expandLabel}>
          <button type="button" aria-haspopup="dialog" onClick={onExpand}
            className="absolute inset-0 cursor-pointer rounded-sm">
            <span className="sr-only">{expandLabel}</span>
          </button>
        </Pista>
      )}
    </div>
  )
}
