import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/*
 * Ilustraciones de línea de la planta para los estados vacíos (EmptyState `ilustracion`). Mismo
 * lenguaje que la guirnalda (components/navidad.tsx): trazo en tinta (currentColor, muted) y un
 * detalle con el acento (--primary); el relleno claro es el color de la tarjeta.
 */

const PRIMARIO = "hsl(var(--primary))"
const PAPEL = "hsl(var(--card))"

const DIBUJOS = {
  /** Camión de personal: Rutas. */
  camion: (
    <>
      <path d="M2 42h60" strokeDasharray="2 3" />
      <rect x="6" y="12" width="50" height="24" rx="4" fill={PAPEL} />
      <path d="M10 16h8v8h-8ZM21 16h8v8h-8ZM32 16h8v8h-8Z" />
      <path d="M43 16h9v8h-9Z" fill={PRIMARIO} />
      <path d="M6 29h50" stroke={PRIMARIO} strokeWidth="2" />
      <circle cx="16" cy="36" r="4" fill={PAPEL} />
      <circle cx="46" cy="36" r="4" fill={PAPEL} />
    </>
  ),
  /** Credencial con cordón: Candidatos y personas. */
  credencial: (
    <>
      <path d="M25 2l7 9 7-9" />
      <rect x="18" y="13" width="28" height="32" rx="3" fill={PAPEL} />
      <path d="M18 19v-3a3 3 0 0 1 3-3h22a3 3 0 0 1 3 3v3Z" fill={PRIMARIO} />
      <rect x="29" y="9" width="6" height="5" rx="1" fill={PAPEL} />
      <circle cx="32" cy="27" r="4" fill={PAPEL} />
      <path d="M25 38q7-7 14 0M25 42h14" />
    </>
  ),
  /** Carpeta con un reporte: Reporte diario y documentos. */
  carpeta: (
    <>
      <path d="M8 14h14l4 4h30v24H8Z" fill={PAPEL} />
      <rect x="15" y="9" width="30" height="22" rx="1.5" fill={PAPEL} />
      <path d="M20 13h20M20 17h20" />
      <path d="M20 21h12" stroke={PRIMARIO} strokeWidth="2" />
      <path d="M6 24h52l-3 18H9Z" fill={PAPEL} />
    </>
  ),
  /** Casco de seguridad: Seguridad e Higiene. */
  casco: (
    <>
      <path d="M14 43h36" strokeDasharray="2 3" />
      <path d="M14 34a18 18 0 0 1 36 0Z" fill={PRIMARIO} />
      <path d="M29 17v17M35 17v17" />
      <rect x="7" y="34" width="50" height="5" rx="2.5" fill={PAPEL} />
    </>
  ),
  /** Calendario con un día marcado: Ausencias y fechas. */
  calendario: (
    <>
      <rect x="12" y="10" width="40" height="32" rx="3" fill={PAPEL} />
      <path d="M12 18v-5a3 3 0 0 1 3-3h34a3 3 0 0 1 3 3v5Z" fill={PRIMARIO} />
      <path d="M22 6v8M42 6v8" />
      <path d="M20 25h.01M28 25h.01M36 25h.01M44 25h.01M20 31h.01M36 31h.01M44 31h.01M20 37h.01M28 37h.01M36 37h.01" strokeWidth="2.4" />
      <rect x="25" y="28" width="6" height="6" rx="1.5" stroke={PRIMARIO} />
    </>
  ),
  /** Libro abierto con separador: Capacitación. */
  libro: (
    <>
      <path d="M32 14q-10-5-22-3v28q12-2 22 3Z" fill={PAPEL} />
      <path d="M32 14q10-5 22-3v28q-12-2-22 3Z" fill={PAPEL} />
      <path d="M32 14v28M15 18q7-1 12 1M15 23q7-1 12 1M15 28q7-1 12 1M37 19q5-2 12-1M37 24q5-2 12-1" />
      <path d="M44 9.5V20l2.5-2 2.5 2V9.2" fill={PRIMARIO} />
    </>
  ),
} satisfies Record<string, ReactNode>

export type Ilustracion = keyof typeof DIBUJOS

export function IlustracionPlanta({ nombre, className }: { nombre: Ilustracion; className?: string }) {
  return (
    <svg viewBox="0 0 64 48" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4"
      strokeLinecap="round" strokeLinejoin="round" className={cn("h-12 w-16 shrink-0 text-muted-foreground", className)}>
      {DIBUJOS[nombre]}
    </svg>
  )
}
