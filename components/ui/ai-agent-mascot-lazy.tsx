"use client"

import type { CSSProperties } from "react"
import dynamic from "next/dynamic"
import { Skeleton } from "@/components/ui/skeleton"
import type { FrogMascotProps } from "./ai-agent-mascot"

/**
 * Únicos tamaños de la rana (px): chica en el encabezado del chat, mediana en la rana flotante y
 * la pantalla inicial, grande en presentaciones (Novedades). No se usan otras medidas.
 */
export const TAMANO_RANA = { mini: 24, chica: 28, mediana: 64, grande: 112 } as const
export type TamanoRana = keyof typeof TAMANO_RANA

const FrogMascotDynamic = dynamic(() => import("./ai-agent-mascot"), {
  ssr: false,
  // Mientras descarga, un círculo del tamaño de la rana para que nada salte.
  loading: () => <Skeleton className="aspect-square w-(--rana-tamano) rounded-full" aria-hidden="true" />,
})

/** Carga diferida de la mascota 3D: three.js solo se descarga cuando se abre el asistente. */
export function FrogMascotLazy({ tamano, ...props }: Omit<FrogMascotProps, "size"> & { tamano: TamanoRana }) {
  const size = TAMANO_RANA[tamano]
  return (
    <span className="contents" style={{ "--rana-tamano": `${size}px` } as CSSProperties}>
      <FrogMascotDynamic {...props} size={size} />
    </span>
  )
}
