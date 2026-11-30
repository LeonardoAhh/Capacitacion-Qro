"use client"

import { useCallback, useRef, useState, type ChangeEvent } from "react"
import { AlertCircle, Camera, RotateCw } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { BlobImage } from "@/components/ui/blob-image"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useRole } from "@/lib/hooks/useRole"
import { notify } from "@/lib/notify"
import { cn } from "@/lib/utils"
import { AreaFilter, useAreaRecorrido } from "./area-filter"
import { CameraCapture } from "./camera-capture"
import { CaptureSheet } from "./capture-sheet"
import { ESTADO_SUBIDA, horaDeCaptura } from "./presentation"
import { useWalkCaptures } from "./use-walk-captures"

/**
 * Captura del recorrido (celular): elegir área una vez y tomar fotos; cada una se comprime y
 * se guarda sola en el teléfono. Los hallazgos se arman después en la PC.
 */
export function WalkCapture() {
  const { canManageSafety, loading: roleLoading } = useRole()
  const { capturas, cargando, error, guardando, agregar, cambiarArea, borrar, estadoDe, reintentar } = useWalkCaptures()
  const [area, elegirArea] = useAreaRecorrido()
  const [abiertaId, setAbiertaId] = useState<string | null>(null)
  const [camaraAbierta, setCamaraAbierta] = useState(false)
  const [aviso, setAviso] = useState("")
  const camaraNativaRef = useRef<HTMLInputElement>(null)
  const abierta = capturas.find(captura => captura.id === abiertaId) ?? null
  const cerrarCamara = useCallback(() => setCamaraAbierta(false), [])
  // Fallidas, o pendientes sin señal: el botón Subir las reintenta (también suben solas al volver la señal).
  const sinSubir = capturas.filter(captura => estadoDe(captura) === "error").length

  if (roleLoading) return <Skeleton className="h-64 w-full rounded-xl" aria-label="Cargando" />
  if (!canManageSafety) return <Alert>
    <AlertDescription>La captura del recorrido es para el equipo de Seguridad e Higiene.</AlertDescription>
  </Alert>

  /** Guarda una foto (del visor propio o de la cámara nativa) con el área actual. */
  const guardarFoto = async (foto: Blob) => {
    if (!area) return
    try {
      await agregar(foto, area)
      setAviso(`Foto guardada en ${area} a las ${horaDeCaptura(new Date().toISOString())}`)
    } catch (cause) {
      notify.error(cause instanceof Error ? cause.message : "No se pudo guardar la foto.")
    }
  }

  // Respaldo: cámara nativa del teléfono (sin permiso de cámara o navegador sin soporte).
  const alTomarFotoNativa = (event: ChangeEvent<HTMLInputElement>) => {
    const archivo = event.target.files?.[0]
    event.target.value = ""
    if (archivo) void guardarFoto(archivo)
  }
  const usarCamaraNativa = () => {
    setCamaraAbierta(false)
    camaraNativaRef.current?.click()
  }

  const confirmarBorrado = async () => {
    if (!abierta) return
    const confirmado = await notify.confirm({
      title: "Borrar foto",
      description: "La foto se borrará del teléfono y de la bandeja del equipo.",
      confirmLabel: "Borrar",
      tone: "destructive",
      appearance: "minimal",
    })
    if (!confirmado) return
    try {
      await borrar(abierta.id)
      setAbiertaId(null)
    } catch (cause) {
      notify.error(cause instanceof Error ? cause.message : "No se pudo borrar la foto.")
    }
  }

  return <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
    <AreaFilter area={area} onChange={elegirArea} />

    <section aria-labelledby="walk-capture-fotos" className="space-y-3">
      <div className="flex min-h-(--control-height-sm) items-center justify-between gap-3">
        <h2 id="walk-capture-fotos" className="text-label-sm text-foreground">
          Fotos del recorrido{capturas.length > 0 && <span className="tabular-nums text-muted-foreground"> · {capturas.length}</span>}
        </h2>
        {sinSubir > 0 && <Button type="button" variant="outline" size="sm" onClick={() => void reintentar()}>
          <RotateCw aria-hidden="true" />Subir {sinSubir}
        </Button>}
      </div>
      {error ? <Alert variant="destructive">
        <AlertCircle className="size-4" aria-hidden="true" />
        <AlertDescription>{error}</AlertDescription>
      </Alert> : cargando ? <div className="grid grid-cols-3 gap-2" aria-label="Cargando fotos">
        {[0, 1, 2].map(i => <Skeleton key={i} className="aspect-square w-full rounded-md" />)}
      </div> : capturas.length === 0 ? <p className="rounded-xl border border-dashed p-(--card-padding) text-center text-body-md text-muted-foreground">
        Aún no hay fotos. Elige el área y toma la primera.
      </p> : <ul className="grid grid-cols-3 gap-2">
        {capturas.map(captura => <li key={captura.id} className="min-w-0">
          <button type="button" onClick={() => setAbiertaId(captura.id)}
            aria-label={`Foto de ${captura.area}, ${horaDeCaptura(captura.tomadaEn)}, ${ESTADO_SUBIDA[estadoDe(captura)]}. Cambiar área o borrar`}
            className="block w-full overflow-hidden rounded-md border border-border bg-card text-left">
            <BlobImage blob={captura.foto} alt="" className="aspect-square w-full bg-muted object-cover" />
            <span className="block truncate px-2 pt-1 text-body-sm text-foreground">{captura.area}</span>
            <span className="block truncate px-2 text-body-sm tabular-nums text-muted-foreground">{horaDeCaptura(captura.tomadaEn)}</span>
            <span className={cn("block truncate px-2 pb-1 text-body-sm", estadoDe(captura) === "error" ? "text-destructive" : "text-muted-foreground")}>
              {ESTADO_SUBIDA[estadoDe(captura)]}
            </span>
          </button>
        </li>)}
      </ul>}
    </section>

    {/* Al alcance del pulgar: el botón queda abajo mientras se recorren las fotos. */}
    <div className="sticky bottom-0 z-10 bg-background pt-3 safe-bottom-content">
      <input ref={camaraNativaRef} type="file" accept="image/jpeg,image/png,image/webp" capture="environment"
        className="sr-only" tabIndex={-1} aria-hidden="true" onChange={alTomarFotoNativa} />
      <Button type="button" className="w-full" disabled={!area} loading={guardando && !camaraAbierta}
        onClick={() => setCamaraAbierta(true)}>
        <Camera aria-hidden="true" />{area ? "Tomar foto" : "Elige el área para tomar fotos"}
      </Button>
      <p role="status" className="sr-only">{aviso}</p>
    </div>

    {camaraAbierta && <CameraCapture area={area} onAreaChange={elegirArea} total={capturas.length}
      ultima={capturas[0] ?? null} onShot={guardarFoto} onClose={cerrarCamara} onFallback={usarCamaraNativa} />}

    {abierta && <CaptureSheet key={abierta.id} captura={abierta} estado={ESTADO_SUBIDA[estadoDe(abierta)]} onClose={() => setAbiertaId(null)}
      onDelete={() => void confirmarBorrado()}
      onAreaChange={valor => {
        cambiarArea(abierta.id, valor).catch(cause =>
          notify.error(cause instanceof Error ? cause.message : "No se pudo cambiar el área."))
      }} />}
  </div>
}
