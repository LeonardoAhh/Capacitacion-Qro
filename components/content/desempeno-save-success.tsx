"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useEffect, useRef } from "react"
import { BadgeCheck, ChevronRight, PenLine, Printer, UserRoundPlus } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { UMBRAL_CALIFICACION_APROBATORIA } from "@/lib/types/desempeno"

interface DesempenoSaveSuccessProps {
  visible: boolean
  nombre?: string
  calificacion?: number
  onPrint: () => void
  onNew: () => void
  onEdit?: () => void
  /** Firmar en pantalla (evaluador y evaluado); convive con Imprimir mientras se autoriza. */
  onSign?: () => void
  /** Evaluador y evaluado ya firmaron: queda cerrada y Corregir datos se cambia por Quitar firmas. */
  firmada?: boolean
  onUnsign?: () => void
  /** Siguiente persona por evaluar: la abre directo, sin volver a buscar. */
  next?: { nombre: string; onStart: () => void } | null
}

export function DesempenoSaveSuccess({ visible, nombre, calificacion, onPrint, onNew, onEdit, onSign, firmada = false, onUnsign, next }: DesempenoSaveSuccessProps) {
  const cardRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!visible) return
    const frame = requestAnimationFrame(() => cardRef.current?.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(frame)
  }, [visible])

  if (!visible) return null
  const approved = calificacion !== undefined && calificacion >= UMBRAL_CALIFICACION_APROBATORIA
  return <Card ref={cardRef} tabIndex={-1} role="status" aria-live="polite" className="print:hidden">
    <CardContent className="flex flex-col gap-4 p-(--card-padding) sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <BadgeCheck className="mt-1 size-5 shrink-0 text-foreground" aria-hidden="true" />
        <div className="min-w-0">
          <h2 className="text-heading-md text-foreground">Evaluación guardada</h2>
          <p className="break-words text-body-md text-muted-foreground">{nombre ? `${nombrePropio(nombre)} · ` : ""}{calificacion !== undefined ? `${calificacion}% · ${approved ? "Resultado aprobatorio" : "Requiere seguimiento"}` : "Lista para imprimir"}</p>
          {firmada && <Badge variant="success" size="sm" icon={PenLine} className="mt-2">Firmada en pantalla</Badge>}
          {firmada
            ? onUnsign && <button type="button" onClick={onUnsign} className="mt-2 block rounded-sm text-label-sm text-foreground underline-offset-4 hover:underline">Quitar firmas para corregir</button>
            : onEdit && <button type="button" onClick={onEdit} className="mt-2 rounded-sm text-label-sm text-foreground underline-offset-4 hover:underline">Corregir datos</button>}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:flex sm:shrink-0">
        <Button type="button" variant="outline" onClick={onNew}><UserRoundPlus aria-hidden="true" />Evaluar otra persona</Button>
        {onSign && !firmada && <Button type="button" variant="outline" onClick={onSign}><PenLine aria-hidden="true" />Firmar</Button>}
        <Button type="button" onClick={onPrint}><Printer aria-hidden="true" />Imprimir</Button>
      </div>
    </CardContent>
    {/* Primero imprimir; después, la siguiente persona de su lista en un clic. */}
    {next && <CardContent className="flex flex-wrap items-center justify-between gap-3 border-t p-(--card-padding)">
      <p className="min-w-0 text-body-md text-muted-foreground">Sigue: <span className="font-medium text-foreground">{nombrePropio(next.nombre)}</span></p>
      <Button type="button" variant="outline" onClick={next.onStart}>Evaluar a la siguiente<ChevronRight aria-hidden="true" /></Button>
    </CardContent>}
  </Card>
}
