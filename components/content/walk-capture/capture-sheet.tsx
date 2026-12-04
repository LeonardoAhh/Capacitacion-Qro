"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useState } from "react"
import { Mic, MicOff, Trash2 } from "lucide-react"
import { BlobImage } from "@/components/ui/blob-image"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { FINDING_DEPARTMENTS } from "@/components/content/safety-home/finding-constraints"
import { notify } from "@/lib/notify"
import { MAX_NOTA_CAPTURA, type Captura } from "@/lib/recorrido/capturas"
import { horaDeCaptura } from "./presentation"
import { useDictado } from "./use-dictado"
import { Pista } from "@/components/ui/tooltip"

/** Foto en grande para corregir su área, anotar un recordatorio corto o borrarla. */
export function CaptureSheet({ captura, estado, onAreaChange, onNoteChange, onDelete, onClose }: {
  captura: Captura
  /** Estado de subida en texto ("En la bandeja", "Sin subir"…). */
  estado: string
  onAreaChange: (area: string) => void
  onNoteChange: (nota: string) => void
  onDelete: () => void
  onClose: () => void
}) {
  const [nota, setNota] = useState(captura.nota ?? "")
  const resumen = `${horaDeCaptura(captura.tomadaEn)} · ${estado}`

  const guardarNota = (valor: string) => {
    const limpia = valor.trim().slice(0, MAX_NOTA_CAPTURA)
    if (limpia !== (captura.nota ?? "").trim()) onNoteChange(limpia)
  }

  const dictado = useDictado({
    onFinal: (texto) => {
      const combinada = (nota.trim() ? `${nota.trim()}. ${texto}` : texto).slice(0, MAX_NOTA_CAPTURA)
      setNota(combinada)
      guardarNota(combinada)
    },
    onError: (mensaje) => notify.error(mensaje),
  })

  const cerrar = () => {
    dictado.detener()
    guardarNota(nota)
    onClose()
  }

  return (
    <ResponsiveShell open onClose={cerrar} size="xs" title="Foto del recorrido">
      <ModalHeader title="Foto del recorrido" subtitle={resumen} onClose={cerrar} />
      <ModalBody className="grid gap-4">
        <BlobImage
          blob={captura.foto}
          alt={`Foto de ${nombrePropio(captura.area)}, ${horaDeCaptura(captura.tomadaEn)}`}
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
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor={`captura-${captura.id}-nota`}>Nota (opcional)</Label>
            <span className="text-body-sm tabular-nums text-muted-foreground">{nota.length}/{MAX_NOTA_CAPTURA}</span>
          </div>
          <div className="flex items-center gap-2">
            <Input
              id={`captura-${captura.id}-nota`}
              value={dictado.escuchando && dictado.parcial ? `${nota.trim()} ${dictado.parcial}`.trim() : nota}
              maxLength={MAX_NOTA_CAPTURA}
              placeholder="Ej. Extintor obstruido en línea 3"
              onChange={event => setNota(event.target.value)}
              onBlur={() => guardarNota(nota)}
              onKeyDown={event => {
                if (event.key === "Enter") {
                  event.preventDefault()
                  cerrar()
                }
              }}
            />
            {dictado.soportado && (
              <Pista texto={dictado.escuchando ? "Detener dictado" : "Dictar nota"}><Button
                type="button"
                variant={dictado.escuchando ? "destructive" : "outline"}
                size="sm"
                className="w-(--control-height-sm) shrink-0 px-0"
                aria-pressed={dictado.escuchando}
                aria-label={dictado.escuchando ? "Detener dictado" : "Dictar nota"}
                onClick={dictado.alternar}
              >
                {dictado.escuchando ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}
              </Button></Pista>
            )}
          </div>
        </div>
      </ModalBody>
      <ModalFooter
        onConfirm={cerrar}
        confirmLabel="Listo"
        secondaryAction={{ label: "Borrar foto", icon: <Trash2 aria-hidden="true" />, variant: "outline", onClick: onDelete }}
      />
    </ResponsiveShell>
  )
}
