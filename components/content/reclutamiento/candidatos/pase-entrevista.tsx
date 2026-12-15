"use client"

import { useEffect, useState } from "react"
import { InlineError } from "@/components/ui/alert"
import { Skeleton } from "@/components/ui/skeleton"
import { formatFechaTabla } from "@/lib/fechas"
import { notify } from "@/lib/notify"
import { nombrePaseDe } from "@/lib/reclutamiento/candidatos-datos"
import type { Candidato } from "@/lib/reclutamiento/candidatos"
import { imagenPase, nombreEnPase } from "@/lib/reclutamiento/pase-entrevista"
import type { Reclutador } from "@/lib/reclutamiento/reclutadores"

export interface Pase {
  imagen: { blob: Blob; url: string } | null
  error: string | null
  copiar: () => Promise<void>
}

/**
 * Genera la imagen del pase solo mientras `activo` (al abrir su vista) y la copia. La vista previa
 * es PaseEntrevista; Copiar va en el pie de quien la muestra.
 */
export function usePaseEntrevista(candidato: Candidato | null, reclutador: Reclutador | null, activo: boolean): Pase {
  const [imagen, setImagen] = useState<{ blob: Blob; url: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const nombre = candidato?.nombre
  const puesto = candidato?.puesto
  const cita = candidato?.fecha_cita

  useEffect(() => {
    if (!activo || !reclutador || !nombre) return
    let vigente = true
    let url: string | null = null
    nombrePaseDe(reclutador.id)
      .then(nombrePase => imagenPase({
        candidato: nombre,
        puesto: puesto ?? "",
        reclutador: nombreEnPase(nombrePase, reclutador.nombre),
        fecha: cita ? formatFechaTabla(cita) : null,
      }))
      .then(blob => {
        if (!vigente) return
        url = URL.createObjectURL(blob)
        setImagen({ blob, url })
        setError(null)
      })
      .catch(err => { if (vigente) setError(err instanceof Error ? err.message : "No se pudo generar el pase") })
    return () => {
      vigente = false
      if (url) URL.revokeObjectURL(url)
      setImagen(null)
    }
  }, [activo, nombre, puesto, cita, reclutador])

  async function copiar() {
    if (!imagen) return
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": imagen.blob })])
      notify.success("Pase copiado")
    } catch {
      notify.error("No se pudo copiar el pase", { description: "Este navegador no copia imágenes" })
    }
  }

  return { imagen, error, copiar }
}

/** Vista previa del pase de entrevista. */
export function PaseEntrevista({ pase, candidato, reclutador }: { pase: Pase; candidato: Candidato; reclutador: Reclutador | null }) {
  if (!reclutador) return <p className="text-body-md text-muted-foreground">Asigna un reclutador al candidato para generar su pase.</p>
  if (pase.error) return <InlineError>{pase.error}</InlineError>
  return pase.imagen
    // eslint-disable-next-line @next/next/no-img-element -- imagen generada en el navegador (URL de blob)
    ? <img src={pase.imagen.url} alt={`Pase de entrevista de ${candidato.nombre}`} className="mx-auto w-full max-w-md" />
    : <Skeleton className="mx-auto aspect-[8/5] w-full max-w-md rounded-(--radius-card)" />
}
