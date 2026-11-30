"use client"

import { Trash2 } from "lucide-react"
import { BlobImage } from "@/components/ui/blob-image"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { FINDING_DEPARTMENTS } from "@/components/content/safety-home/finding-constraints"
import type { Captura } from "@/lib/recorrido/capturas"
import { horaDeCaptura } from "./presentation"

/** Foto en grande para corregir su área (se guarda al elegirla, también en la bandeja) o borrarla. */
export function CaptureSheet({ captura, estado, onAreaChange, onDelete, onClose }: {
  captura: Captura
  /** Estado de subida en texto ("En la bandeja", "Sin subir"…). */
  estado: string
  onAreaChange: (area: string) => void
  onDelete: () => void
  onClose: () => void
}) {
  const resumen = `${horaDeCaptura(captura.tomadaEn)} · ${estado}`
  return (
    <ResponsiveShell open onClose={onClose} size="xs" title="Foto del recorrido">
      <ModalHeader title="Foto del recorrido" subtitle={resumen} onClose={onClose} />
      <div className="grid gap-4 overflow-y-auto p-(--card-padding)">
        <BlobImage
          blob={captura.foto}
          alt={`Foto de ${captura.area}, ${horaDeCaptura(captura.tomadaEn)}`}
          className="aspect-[4/3] w-full rounded-md border border-border bg-muted object-cover"
        />
        <p className="text-body-sm tabular-nums text-muted-foreground">{resumen}</p>
        <div className="grid gap-2">
          <Label htmlFor={`captura-${captura.id}-area`}>Área</Label>
          <Select value={captura.area} onValueChange={onAreaChange}>
            <SelectTrigger id={`captura-${captura.id}-area`}><SelectValue /></SelectTrigger>
            <SelectContent matchTriggerWidth>
              {FINDING_DEPARTMENTS.map(area => <SelectItem key={area} value={area}>{area}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>
      <ModalFooter
        onConfirm={onClose}
        confirmLabel="Listo"
        secondaryAction={{ label: "Borrar foto", icon: <Trash2 aria-hidden="true" />, variant: "outline", onClick: onDelete }}
      />
    </ResponsiveShell>
  )
}
