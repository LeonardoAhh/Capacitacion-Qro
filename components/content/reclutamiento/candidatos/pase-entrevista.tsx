"use client"

import { useEffect, useState } from "react"
import { Copy, Download, Share2 } from "lucide-react"
import { InlineError } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { formatDiaCompleto } from "@/components/ui/month-calendar"
import { Skeleton } from "@/components/ui/skeleton"
import { notify } from "@/lib/notify"
import { nombrePaseDe } from "@/lib/reclutamiento/candidatos-datos"
import type { Candidato } from "@/lib/reclutamiento/candidatos"
import { imagenPase, nombreArchivoPase, nombreEnPase } from "@/lib/reclutamiento/pase-entrevista"
import type { Reclutador } from "@/lib/reclutamiento/reclutadores"

function descargar(blob: Blob, archivo: string) {
  const url = URL.createObjectURL(blob)
  const enlace = document.createElement("a")
  enlace.href = url
  enlace.download = archivo
  enlace.click()
  URL.revokeObjectURL(url)
}

/** Pase de entrevista como imagen: vista previa, Copiar y Compartir (o Descargar). */
export function PaseEntrevista({ candidato, reclutador }: { candidato: Candidato; reclutador: Reclutador | null }) {
  const [imagen, setImagen] = useState<{ blob: Blob; url: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const archivo = nombreArchivoPase(candidato.nombre)

  useEffect(() => {
    if (!reclutador) return
    let vigente = true
    let url: string | null = null
    nombrePaseDe(reclutador.id)
      .then(nombrePase => imagenPase({
        candidato: candidato.nombre,
        puesto: candidato.puesto,
        reclutador: nombreEnPase(nombrePase, reclutador.nombre),
        fecha: candidato.fecha_cita ? formatDiaCompleto(candidato.fecha_cita) : null,
      }))
      .then(blob => {
        if (!vigente) return
        url = URL.createObjectURL(blob)
        setImagen({ blob, url })
      })
      .catch(err => { if (vigente) setError(err instanceof Error ? err.message : "No se pudo generar el pase") })
    return () => {
      vigente = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [candidato.nombre, candidato.puesto, candidato.fecha_cita, reclutador])

  if (!reclutador) return <p className="text-body-md text-muted-foreground">Asigna un reclutador al candidato para generar su pase.</p>
  if (error) return <InlineError>{error}</InlineError>

  const archivoPng = imagen && new File([imagen.blob], archivo, { type: "image/png" })
  const puedeCompartir = Boolean(archivoPng && navigator.canShare?.({ files: [archivoPng] }))

  async function copiar() {
    if (!imagen) return
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": imagen.blob })])
      notify.success("Pase copiado")
    } catch {
      notify.error("No se pudo copiar el pase", { description: "Este navegador no copia imágenes; descárgalo" })
    }
  }

  async function compartir() {
    if (!imagen || !archivoPng) return
    if (!puedeCompartir) { descargar(imagen.blob, archivo); return }
    try {
      await navigator.share({ files: [archivoPng], title: "Pase de entrevista" })
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError")) notify.error("No se pudo compartir el pase")
    }
  }

  return (
    <div className="space-y-4">
      {imagen
        // eslint-disable-next-line @next/next/no-img-element -- imagen generada en el navegador (URL de blob)
        ? <img src={imagen.url} alt={`Pase de entrevista de ${candidato.nombre}`} className="mx-auto w-full max-w-72 rounded-(--radius-card) border" />
        : <Skeleton className="mx-auto aspect-[4/5] w-full max-w-72" />}
      <div className="flex justify-center gap-2">
        <Button type="button" variant="outline" size="sm" disabled={!imagen} onClick={() => void copiar()}>
          <Copy aria-hidden="true" />Copiar
        </Button>
        <Button type="button" size="sm" disabled={!imagen} onClick={() => void compartir()}>
          {puedeCompartir ? <><Share2 aria-hidden="true" />Compartir</> : <><Download aria-hidden="true" />Descargar</>}
        </Button>
      </div>
    </div>
  )
}
