"use client"

import { useMemo, useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { SearchInput } from "@/components/ui/search-input"
import { cerrarHallazgoConCapturas, type CapturaBandeja } from "@/lib/recorrido/bandeja"
import { notify } from "@/lib/notify"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { cn } from "@/lib/utils"
import { MAX_FINDING_IMAGES, type FindingPreview } from "./finding-constraints"
import { FindingBadges } from "./finding-parts"

const normalizar = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()

/**
 * Cierra un hallazgo abierto usando fotos del recorrido como evidencia de cumplimiento.
 * Primero se listan los del área de las fotos; luego el resto, del más reciente al más antiguo.
 */
export function CloseFindingDialog({ fotos, area, findings, onClose, onClosed }: {
  fotos: CapturaBandeja[]
  /** Área que más se repite en las fotos elegidas. */
  area: string
  findings: FindingPreview[]
  onClose: () => void
  onClosed: () => Promise<void>
}) {
  const [busqueda, setBusqueda] = useState("")
  const [elegido, setElegido] = useState("")
  const [guardando, setGuardando] = useState(false)

  const abiertos = useMemo(() => {
    const disponibles = findings.filter(finding => finding.status !== "Cerrado")
    const delArea = disponibles.filter(finding => finding.area === area)
    const otros = disponibles.filter(finding => finding.area !== area)
    return [...delArea, ...otros]
  }, [findings, area])

  const visibles = useMemo(() => {
    const q = normalizar(busqueda.trim())
    if (!q) return abiertos
    return abiertos.filter(finding => normalizar(`${finding.title} ${finding.area} ${finding.responsible}`).includes(q))
  }, [abiertos, busqueda])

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
      <DialogContent className="sm:max-w-xl" footer={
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
            <div className="space-y-3">
              <SearchInput value={busqueda} onValueChange={setBusqueda} label="Buscar hallazgo" placeholder="Buscar por título, área o responsable" />
              {visibles.length === 0 ? (
                <p className="text-body-md text-muted-foreground">Ningún hallazgo coincide con la búsqueda.</p>
              ) : (
                <RadioGroup value={elegido} onValueChange={setElegido} aria-label="Hallazgo a cerrar"
                  className="max-h-72 gap-0 overflow-y-auto rounded-md border border-border">
                  {visibles.map(finding => (
                    <label key={finding.id} htmlFor={`cerrar-${finding.id}`}
                      className={cn("flex cursor-pointer items-start gap-3 border-b border-border px-3 py-2.5 last:border-b-0",
                        elegido === finding.id ? "bg-muted" : "hover:bg-muted/50")}>
                      <RadioGroupItem id={`cerrar-${finding.id}`} value={finding.id} className="mt-0.5" disabled={guardando} />
                      <span className="min-w-0 flex-1 space-y-1">
                        <span className="block truncate text-label-sm text-foreground">{finding.title}</span>
                        <span className="block truncate text-body-sm text-muted-foreground">
                          {finding.area} · {finding.date} · {finding.responsible}
                        </span>
                        <FindingBadges finding={finding} nowrap />
                      </span>
                    </label>
                  ))}
                </RadioGroup>
              )}
              {excede && (
                <p className="text-body-sm text-destructive">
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
