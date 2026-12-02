import type { CSSProperties, SVGProps } from "react"
import { cn } from "@/lib/utils"

/** Orden de dither 3×3 (fila por fila): en qué turno se llena y se vacía cada celda. */
const ORDEN = [0, 7, 3, 6, 5, 2, 4, 1, 8]
const CELDA = 3
const PASO = 4.5

/**
 * Indicador de carga del sistema: una cuadrícula de 3×3 celdas que se llenan y vacían en orden
 * de dither, en el color del texto. Es un SVG, así que toma el tamaño de los íconos donde va
 * (`size-4` por defecto; dentro de un Button, el de sus íconos). Sin `label` es decorativo; con
 * `label`, se anuncia como estado. Con movimiento reducido queda quieto, a medio llenar.
 */
export function Spinner({ label, className, ...props }: Omit<SVGProps<SVGSVGElement>, "children"> & {
  /** Qué está cargando, para lectores de pantalla ("Buscando empleado"). */
  label?: string
}) {
  return (
    <svg
      viewBox="0 0 12 12"
      fill="currentColor"
      data-spinner=""
      className={cn("spinner-dither size-4 shrink-0", className)}
      {...(label ? { role: "status", "aria-label": label } : { "aria-hidden": true })}
      {...props}
    >
      {ORDEN.map((turno, index) => (
        <rect
          key={index}
          x={(index % 3) * PASO}
          y={Math.floor(index / 3) * PASO}
          width={CELDA}
          height={CELDA}
          rx={0.6}
          // Sin movimiento, las primeras cinco celdas del orden quedan llenas.
          data-lleno={turno < 5 ? "" : undefined}
          style={{ "--spinner-turno": turno } as CSSProperties}
        />
      ))}
    </svg>
  )
}
