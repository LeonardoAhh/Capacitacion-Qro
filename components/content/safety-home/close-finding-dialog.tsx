"use client"

import { useMemo, useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cerrarHallazgoConCapturas, type CapturaBandeja } from "@/lib/recorrido/bandeja"
import { notify } from "@/lib/notify"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { MAX_FINDING_IMAGES, type FindingPreview } from "./finding-constraints"

/**
 * Cierra un hallazgo abierto usando fotos del recorrido como evidencia de cumplimiento.
 * Los hallazgos se agrupan por sus departamentos (un compartido va una sola vez, en "Almacén, Calidad");
 * los grupos que incluyen el departamento de las fotos van primero.
 */
export function CloseFindingDialog({ fotos, area, findings, onClose, onClosed }: {
  fotos: CapturaBandeja[]
  /** Área que más se repite en las fotos elegidas. */
  area: string
  findings: FindingPreview[]
  onClose: () => void
  onClosed: () => Promise<void>
}) {
  const [elegido, setElegido] = useState("")
  const [guardando, setGuardando] = useState(false)

  const abiertos = useMemo(() => findings.filter(finding => finding.status !== "Cerrado"), [findings])
  const grupos = useMemo(() => {
    const porAreas = new Map<string, { incluyeArea: boolean; findings: FindingPreview[] }>()
    for (const finding of abiertos) {
      const clave = finding.areas.join(", ")
      const grupo = porAreas.get(clave)
      if (grupo) grupo.findings.push(finding)
      else porAreas.set(clave, { incluyeArea: finding.areas.includes(area), findings: [finding] })
    }
    return [...porAreas.entries()]
      .sort(([a, ga], [b, gb]) => Number(gb.incluyeArea) - Number(ga.incluyeArea) || a.localeCompare(b, "es"))
      .map(([clave, grupo]) => [clave, grupo.findings] as const)
  }, [abiertos, area])

  const seleccionado = abiertos.find(finding => finding.id === elegido) ?? null
  const lugares = seleccionado ? MAX_FINDING_IMAGES - seleccionado.completionEvidencePaths.length : MAX_FINDING_IMAGES
  const excede = fotos.length > lugares

  const guardar = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!seleccionado || excede || guardando) return
    setGuardando(true)
    try {
      await cerrarHallazgoConCapturas(seleccionado.id, fotos, MAX_FINDING_IMAGES)
      notify.success("Hallazgo cerrado", { description: seleccionado.title })
      await onClosed()
      onClose()
    } catch (err) {
      notify.error(describeSupabaseError(err, "No se pudo cerrar el hallazgo"))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !guardando) onClose() }}>
      <DialogContent size="md" footer={
        <DialogFooter>
          <Button type="button" variant="outline" disabled={guardando} onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="close-finding-form" disabled={!seleccionado || excede} loading={guardando}>
            Cerrar hallazgo
          </Button>
        </DialogFooter>
      }>
        <form id="close-finding-form" onSubmit={guardar} className="space-y-5">
          <DialogHeader>
            <DialogTitle>Cerrar hallazgo</DialogTitle>
            <DialogDescription>
              {fotos.length === 1 ? "La foto queda" : `Las ${fotos.length} fotos quedan`} como evidencia de cumplimiento del hallazgo que elijas.
            </DialogDescription>
          </DialogHeader>

          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {fotos.map((foto, index) => (
              <li key={foto.id}>
                {/* eslint-disable-next-line @next/next/no-img-element -- URL firmada temporal de Storage */}
                <img src={foto.url} alt={`Evidencia ${index + 1}`} className="aspect-square w-full rounded-md border border-border bg-muted object-cover" />
              </li>
            ))}
          </ul>

          {abiertos.length === 0 ? (
            <p className="rounded-xl border border-dashed p-(--card-padding) text-center text-body-md text-muted-foreground">
              No hay hallazgos abiertos ni en seguimiento.
            </p>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="close-finding-target">Hallazgo</Label>
              <Select value={elegido} onValueChange={setElegido} disabled={guardando}>
                <SelectTrigger id="close-finding-target" aria-invalid={excede || undefined} title={seleccionado?.title}>
                  <SelectValue placeholder="Seleccionar" />
                </SelectTrigger>
                <SelectContent matchTriggerWidth>
                  {grupos.map(([grupo, lista]) => (
                    <SelectGroup key={grupo}>
                      <SelectLabel>{grupo}</SelectLabel>
                      {lista.map(finding => (
                        <SelectItem key={finding.id} value={finding.id}>{finding.title} · {finding.date}</SelectItem>
                      ))}
                    </SelectGroup>
                  ))}
                </SelectContent>
              </Select>
              {excede && (
                <p role="alert" className="text-body-sm text-destructive">
                  Ese hallazgo ya tiene {seleccionado?.completionEvidencePaths.length} evidencias; solo caben {lugares} fotos más.
                </p>
              )}
            </div>
          )}
        </form>
      </DialogContent>
    </Dialog>
  )
}
