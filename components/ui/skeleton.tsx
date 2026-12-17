"use client"

import { useLayoutEffect, useRef } from "react"
import { MOTION } from "@/lib/motion"
import { cn } from "@/lib/utils"
import { REDUCED_MOTION_QUERY } from "@/lib/hooks/useMediaQuery"

const SKELETON = "ui-skeleton rounded-md bg-foreground/7"

/** Contenedores que ya esperan su contenido: varios esqueletos hermanos lo animan una sola vez. */
const esperando = new WeakSet<Element>()

function movimientoReducido() {
  return document.documentElement.classList.contains("reduce-motion") || window.matchMedia(REDUCED_MOTION_QUERY).matches
}

/**
 * Al irse el esqueleto, lo que llega en su lugar (en el mismo contenedor y el mismo render) aparece
 * con un fundido corto en vez de saltar. Solo anima lo recién insertado: lo que ya estaba no parpadea.
 */
function useFundidoAlCargar() {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const contenedor = ref.current?.parentElement
    return () => {
      if (!contenedor?.isConnected || esperando.has(contenedor) || movimientoReducido()) return
      esperando.add(contenedor)
      const observador = new MutationObserver(registros => {
        for (const registro of registros) {
          registro.addedNodes.forEach(nodo => {
            if (nodo instanceof HTMLElement) {
              nodo.animate({ opacity: [0, 1] }, { duration: MOTION.fast * 1000, easing: `cubic-bezier(${MOTION.easeOut.join(",")})` })
            }
          })
        }
      })
      observador.observe(contenedor, { childList: true })
      // El contenido entra en el mismo commit que quita el esqueleto; un cuadro basta.
      requestAnimationFrame(() => {
        observador.disconnect()
        esperando.delete(contenedor)
      })
    }
  }, [])
  return ref
}

/**
 * Lugar de algo que carga. El tinte es relativo (texto al 7%), así se ve igual sobre tarjeta y
 * sobre la bandeja de main; el brillo lo recorre de izquierda a derecha y espera 150ms antes de
 * asomarse (globals.css). Lo que lo reemplaza entra con un fundido corto.
 */
function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  const ref = useFundidoAlCargar()
  return <div ref={ref} className={cn(SKELETON, className)} {...props} />
}

/**
 * Renglones de una lista o tabla que carga; `label` dice qué se está cargando. Cada renglón mide lo
 * que una fila de tabla (--table-row-height) y se separan por 1px, como las filas: al cargar no brinca.
 */
function SkeletonList({ label, rows = 6, className }: { label: string; rows?: number; className?: string }) {
  const ref = useFundidoAlCargar()
  return (
    <div ref={ref} role="status" aria-label={label} className={cn("space-y-px", className)}>
      {Array.from({ length: rows }, (_, index) => <div key={index} className={cn(SKELETON, "h-(--table-row-height) w-full")} />)}
    </div>
  )
}

export { Skeleton, SkeletonList }
