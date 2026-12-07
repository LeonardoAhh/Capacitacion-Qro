"use client"

import { useRef, useState, type PointerEvent } from "react"
import { Eraser } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/** Lienzo 3:1 en unidades del SVG; la firma se escala con el ancho de la pantalla. */
const ANCHO = 600
const ALTO = 200
/** Tinta de la firma guardada: oscura para el formato impreso (en pantalla oscura se invierte). */
const TINTA = "#111827"

type Punto = readonly [number, number]

/** Trazo suavizado: curvas por los puntos medios, para que no se vean los saltos del puntero. */
function trazo(puntos: readonly Punto[]): string {
  const [primero, ...resto] = puntos
  if (!primero) return ""
  if (resto.length === 0) return `M${primero[0]} ${primero[1]}l0.1 0`
  let d = `M${primero[0]} ${primero[1]}`
  for (let i = 0; i < resto.length - 1; i++) {
    const [x, y] = resto[i]
    const [nx, ny] = resto[i + 1]
    d += `Q${x} ${y} ${((x + nx) / 2).toFixed(1)} ${((y + ny) / 2).toFixed(1)}`
  }
  const ultimo = resto[resto.length - 1]
  return `${d}L${ultimo[0]} ${ultimo[1]}`
}

/** SVG que se guarda: solo trazos, sin texto ni scripts. */
function aSvg(trazos: readonly (readonly Punto[])[]): string {
  const d = trazos.map(trazo).join("")
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ANCHO} ${ALTO}"><path d="${d}" fill="none" stroke="${TINTA}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`
}

/** Firma guardada como fuente de <img> (una imagen SVG no ejecuta nada). */
export function firmaSrc(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/** Firma guardada en pantalla: en tema oscuro la tinta se invierte para que se lea. */
export function FirmaImagen({ svg, nombre, className }: { svg: string; nombre: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- SVG en línea (data URL): next/image no aplica.
  return <img src={firmaSrc(svg)} alt={`Firma de ${nombre}`} className={cn("dark:invert", className)} />
}

/**
 * Cuadro para firmar con el dedo, lápiz o mouse. Entrega la firma como SVG al soltar cada trazo
 * (null si está vacío). Borrar empieza de nuevo.
 */
export function SignaturePad({ label, onChange, className }: {
  /** Quién firma, para lectores de pantalla y la indicación bajo la línea. */
  label: string
  onChange: (svg: string | null) => void
  className?: string
}) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [trazos, setTrazos] = useState<Punto[][]>([])
  // Copia al día para soltar el trazo: el estado del render puede ir un movimiento atrás.
  const trazosRef = useRef<Punto[][]>([])
  const dibujando = useRef(false)
  const actualizar = (siguiente: Punto[][]) => {
    trazosRef.current = siguiente
    setTrazos(siguiente)
  }

  const punto = (event: PointerEvent<SVGSVGElement>): Punto => {
    const rect = svgRef.current!.getBoundingClientRect()
    return [
      Math.round(((event.clientX - rect.left) / rect.width) * ANCHO),
      Math.round(((event.clientY - rect.top) / rect.height) * ALTO),
    ]
  }

  const borrar = () => {
    actualizar([])
    onChange(null)
  }

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="relative overflow-hidden rounded-md border bg-card">
        <svg
          ref={svgRef}
          role="img"
          aria-label={trazos.length ? `Firma de ${label}` : `Espacio para la firma de ${label}`}
          viewBox={`0 0 ${ANCHO} ${ALTO}`}
          className="block aspect-[3/1] w-full cursor-crosshair touch-none select-none text-foreground"
          onPointerDown={event => {
            event.currentTarget.setPointerCapture(event.pointerId)
            dibujando.current = true
            actualizar([...trazosRef.current, [punto(event)]])
          }}
          onPointerMove={event => {
            if (!dibujando.current) return
            const actuales = trazosRef.current
            actualizar([...actuales.slice(0, -1), [...actuales[actuales.length - 1], punto(event)]])
          }}
          onPointerUp={event => {
            if (!dibujando.current) return
            dibujando.current = false
            if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
            onChange(aSvg(trazosRef.current))
          }}
          onPointerCancel={() => { dibujando.current = false }}
        >
          {/* Línea de firma, como en el formato. */}
          <line x1="40" x2={ANCHO - 40} y1={ALTO - 44} y2={ALTO - 44} className="stroke-border" strokeWidth="2" />
          <path d={trazos.map(trazo).join("")} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {trazos.length === 0 && (
          <p aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/3 text-center text-body-sm text-muted-foreground">
            Firma aquí
          </p>
        )}
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-body-sm text-muted-foreground">{label}</p>
        <Button type="button" variant="ghost" size="xs" className="text-muted-foreground" onClick={borrar} disabled={trazos.length === 0}>
          <Eraser aria-hidden="true" />Borrar
        </Button>
      </div>
    </div>
  )
}
