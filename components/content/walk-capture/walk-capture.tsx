"use client"
import { EmptyState } from "@/components/ui/empty-state"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { Spinner } from "@/components/ui/spinner"
import { useCallback, useMemo, useRef, useState, type ChangeEvent } from "react"
import { BadgeAlert, Camera, BadgeCheck, Clock, ImagePlus, RotateCw, StickyNote } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { BlobImage } from "@/components/ui/blob-image"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useRole } from "@/lib/hooks/useRole"
import { notify } from "@/lib/notify"
import type { Captura } from "@/lib/recorrido/capturas"
import { cn } from "@/lib/utils"
import { AreaFilter, useAreaRecorrido } from "./area-filter"
import { CameraCapture } from "./camera-capture"
import { CaptureSheet } from "./capture-sheet"
import { WalkCaptureDesktopNotice } from "./mobile-only-notice"
import { ESTADO_SUBIDA, horaDeCaptura } from "./presentation"
import { useWalkCaptures } from "./use-walk-captures"
import { Pista } from "@/components/ui/tooltip"

const fotos = (n: number) => `${n} ${n === 1 ? "foto" : "fotos"}`

/** Agrupa fotos por área conservando el orden de la más reciente. */
function agruparPorArea(capturas: readonly Captura[]): [string, Captura[]][] {
  const grupos = new Map<string, Captura[]>()
  for (const captura of capturas) {
    const lista = grupos.get(captura.area)
    if (lista) lista.push(captura)
    else grupos.set(captura.area, [captura])
  }
  return [...grupos.entries()]
}

/**
 * Captura del recorrido (celular): elegir área una vez y tomar fotos; cada una se comprime y
 * se guarda sola en el teléfono. Los hallazgos se arman después en la PC.
 */
export function WalkCapture() {
  const { canManageSafety, loading: roleLoading } = useRole()
  const { capturas, cargando, error, guardando, agregar, agregarVarias, cambiarArea, cambiarNota, borrar, estadoDe, reintentar } = useWalkCaptures()
  const [area, elegirArea] = useAreaRecorrido()
  const [abiertaId, setAbiertaId] = useState<string | null>(null)
  const [camaraAbierta, setCamaraAbierta] = useState(false)
  const [aviso, setAviso] = useState("")
  const camaraNativaRef = useRef<HTMLInputElement>(null)
  const galeriaRef = useRef<HTMLInputElement>(null)
  const abierta = capturas.find(captura => captura.id === abiertaId) ?? null
  const cerrarCamara = useCallback(() => setCamaraAbierta(false), [])
  const grupos = useMemo(() => agruparPorArea(capturas), [capturas])
  // Fallidas, o pendientes sin señal: Reintentar las sube (también suben solas al volver la señal).
  const sinSubir = capturas.filter(captura => estadoDe(captura) === "error").length
  const subiendo = capturas.filter(captura => estadoDe(captura) === "subiendo").length
  const enTelefono = capturas.filter(captura => estadoDe(captura) === "en-telefono").length

  if (roleLoading) {
    return (
      <div role="status" aria-label="Cargando recorrido" className="mx-auto flex w-full max-w-xl flex-col gap-6">
        <Skeleton className="h-(--control-height-sm) w-44 rounded-md" />
        <div className="space-y-3">
          <Skeleton className="h-4 w-36" />
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
            {[0, 1, 2].map(i => <Skeleton key={i} className="aspect-square w-full rounded-md" />)}
          </div>
        </div>
      </div>
    )
  }

  if (!canManageSafety) {
    return (
      <Alert className="mx-auto max-w-xl">
        <BadgeAlert className="size-4" aria-hidden="true" />
        <AlertDescription>La captura del recorrido es para el equipo de Seguridad e Higiene.</AlertDescription>
      </Alert>
    )
  }

  /** Guarda una foto con el área actual; del visor propio llega ya comprimida en un solo paso. */
  const guardarFoto = async (foto: Blob, yaComprimida = false) => {
    if (!area) return
    try {
      await agregar(foto, area, { yaComprimida })
      setAviso(`Foto guardada en ${area} a las ${horaDeCaptura(new Date().toISOString())}`)
    } catch (cause) {
      notify.error(cause instanceof Error ? cause.message : "No se pudo guardar la foto.")
    }
  }

  const guardarDesdeVisor = (foto: Blob) => guardarFoto(foto, true)

  // Respaldo: cámara nativa del teléfono (sin permiso de cámara o navegador sin soporte).
  const alTomarFotoNativa = (event: ChangeEvent<HTMLInputElement>) => {
    const archivo = event.target.files?.[0]
    event.target.value = ""
    if (archivo) void guardarFoto(archivo, false)
  }
  const usarCamaraNativa = () => {
    setCamaraAbierta(false)
    camaraNativaRef.current?.click()
  }

  // Importación en lote desde galería (fotos tomadas con la cámara nativa del teléfono).
  const alElegirDeGaleria = (event: ChangeEvent<HTMLInputElement>) => {
    const archivos = Array.from(event.target.files ?? [])
    event.target.value = ""
    if (!archivos.length || !area) return
    void agregarVarias(archivos, area)
      .then(() => {
        const texto = archivos.length === 1 ? "1 foto agregada" : `${archivos.length} fotos agregadas`
        setAviso(`${texto} en ${area}`)
      })
      .catch(cause => notify.error(cause instanceof Error ? cause.message : "No se pudieron guardar las fotos."))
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

  return (
    <>
      <WalkCaptureDesktopNotice />

      {/* Ocupa la pantalla para que la cámara y la galería queden abajo, al alcance del pulgar. */}
      <div className="workspace-content-fill mx-auto flex w-full max-w-xl flex-col gap-6 md:hidden">
      <div className="space-y-2">
        <AreaFilter area={area} onChange={elegirArea} />
        {/* Una línea que explica los íconos de las miniaturas: dónde están las fotos ahora. */}
        {!cargando && !error && capturas.length > 0 && (
          <div role="status" className="flex min-h-(--control-height-sm) items-center justify-between gap-2 text-body-sm">
            {sinSubir > 0 ? (
              <>
                <span className="flex items-center gap-1.5 text-destructive">
                  <BadgeAlert className="size-4 shrink-0" aria-hidden="true" />
                  {fotos(sinSubir)} sin subir
                </span>
                <Button type="button" variant="outline" size="sm" onClick={() => void reintentar()}>
                  <RotateCw aria-hidden="true" />Reintentar
                </Button>
              </>
            ) : subiendo > 0 ? (
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <Spinner className="size-4 shrink-0" />
                Subiendo {fotos(subiendo + enTelefono)}…
              </span>
            ) : enTelefono > 0 ? (
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <Clock className="size-4 shrink-0" aria-hidden="true" />
                {fotos(enTelefono)} en el teléfono: se suben solas al tener señal
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-success">
                <BadgeCheck className="size-4 shrink-0" aria-hidden="true" />
                Todas en la bandeja de Safe Walk
              </span>
            )}
          </div>
        )}
      </div>

      <section aria-labelledby="walk-capture-fotos" className="space-y-5">
        <h2 id="walk-capture-fotos" className="sr-only">Fotos del recorrido</h2>

        {error ? (
          <Alert variant="destructive">
            <BadgeAlert className="size-4" aria-hidden="true" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : cargando ? (
          <div className="space-y-3" aria-label="Cargando fotos">
            <Skeleton className="h-4 w-36" />
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
              {[0, 1, 2].map(i => <Skeleton key={i} className="aspect-square w-full rounded-md" />)}
            </div>
          </div>
        ) : capturas.length === 0 ? (
          <EmptyState>
            {area ? `Aún no hay fotos. Toma la primera en ${area}.` : "Aún no hay fotos. Elige el área y toma la primera."}
          </EmptyState>
        ) : (
          grupos.map(([grupoArea, fotos]) => (
            <div key={grupoArea} className="space-y-2">
              <h3 className="text-eyebrow uppercase text-muted-foreground">
                {grupoArea} <span className="tabular-nums">· {fotos.length}</span>
              </h3>
              <ul className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                {fotos.map(captura => {
                  const estado = estadoDe(captura)
                  const conError = estado === "error"
                  return (
                    <li key={captura.id} className="min-w-0">
                      <button
                        type="button"
                        onClick={() => setAbiertaId(captura.id)}
                        aria-label={`Foto de ${nombrePropio(captura.area)}, ${horaDeCaptura(captura.tomadaEn)}, ${ESTADO_SUBIDA[estado]}. Cambiar área o borrar`}
                        className={cn(
                          "group relative block aspect-square w-full cursor-pointer overflow-hidden rounded-md border bg-muted transition-colors focus-inset motion-reduce:transition-none",
                          conError ? "border-destructive" : "border-border hover:border-muted-foreground/60",
                        )}
                      >
                        <BlobImage
                          blob={captura.foto}
                          alt=""
                          className="size-full object-cover transition-transform duration-(--motion-fast-duration) group-hover:scale-[1.02] motion-reduce:transform-none"
                        />
                        {conError ? (
                          <span
                            aria-hidden="true"
                            className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-md bg-destructive text-destructive-foreground"
                          >
                            <BadgeAlert className="size-3.5" />
                          </span>
                        ) : estado === "subiendo" ? (
                          <span
                            aria-hidden="true"
                            className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-md border border-border bg-card text-foreground"
                          >
                            <Spinner className="size-3.5" />
                          </span>
                        ) : estado === "en-telefono" ? (
                          <span
                            aria-hidden="true"
                            className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-md border border-border bg-card text-muted-foreground"
                          >
                            <Clock className="size-3.5" />
                          </span>
                        ) : null}
                        {captura.nota && (
                          <span
                            aria-hidden="true"
                            className="absolute bottom-1.5 left-1.5 grid size-6 place-items-center rounded-md border border-border bg-card text-foreground"
                          >
                            <StickyNote className="size-3.5" />
                          </span>
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))
        )}
      </section>

      {/* Al alcance del pulgar: importar desde galería o abrir el visor sin mover la mano. */}
      {/* Fondo de la bandeja (no bg-background): fija, tapa lo que pasa por debajo sin verse como otra franja. */}
      <div className="sticky bottom-0 z-10 mt-auto border-t border-border bg-(--workspace-tray) pt-3 safe-bottom-content">
        <input
          ref={camaraNativaRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={alTomarFotoNativa}
        />
        <input
          ref={galeriaRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={alElegirDeGaleria}
        />
        <div className="flex items-center gap-2">
          <Pista texto={"Subir desde galería"}><Button
            type="button"
            variant="outline"
            className="w-(--control-height) shrink-0 px-0"
            disabled={!area || guardando}
            aria-label="Subir fotos desde galería"
            onClick={() => galeriaRef.current?.click()}
          >
            <ImagePlus aria-hidden="true" />
          </Button></Pista>
          <Button
            type="button"
            className="min-w-0 flex-1"
            disabled={!area}
            loading={guardando && !camaraAbierta}
            onClick={() => setCamaraAbierta(true)}
          >
            <Camera aria-hidden="true" />{area ? "Tomar foto" : "Elige el área para tomar fotos"}
          </Button>
        </div>
        <p role="status" className="sr-only">{aviso}</p>
      </div>

      {camaraAbierta && (
        <CameraCapture
          area={area}
          onAreaChange={elegirArea}
          total={capturas.length}
          ultima={capturas[0] ?? null}
          onShot={guardarDesdeVisor}
          onNote={(id, nota) => {
            cambiarNota(id, nota).catch(cause =>
              notify.error(cause instanceof Error ? cause.message : "No se pudo guardar la nota."))
          }}
          onClose={cerrarCamara}
          onFallback={usarCamaraNativa}
        />
      )}

      {abierta && (
        <CaptureSheet
          key={abierta.id}
          captura={abierta}
          estado={ESTADO_SUBIDA[estadoDe(abierta)]}
          onClose={() => setAbiertaId(null)}
          onDelete={() => void confirmarBorrado()}
          onAreaChange={valor => {
            cambiarArea(abierta.id, valor).catch(cause =>
              notify.error(cause instanceof Error ? cause.message : "No se pudo cambiar el área."))
          }}
          onNoteChange={valor => {
            cambiarNota(abierta.id, valor).catch(cause =>
              notify.error(cause instanceof Error ? cause.message : "No se pudo guardar la nota."))
          }}
        />
      )}
      </div>
    </>
  )
}
