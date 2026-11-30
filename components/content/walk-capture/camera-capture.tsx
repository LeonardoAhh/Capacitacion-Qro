"use client"

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Flashlight, FlashlightOff, X } from "lucide-react"
import { BlobImage } from "@/components/ui/blob-image"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { Captura } from "@/lib/recorrido/capturas"
import { AreaFilter } from "./area-filter"
import { CameraPermission, type VistaPermiso } from "./camera-permission"
import { camaraSoportada, useCamara, usePermisoCamara } from "./use-camara"

const DESTELLO_MS = 150

/**
 * Visor propio a pantalla completa: la cámara se queda abierta y cada disparo se guarda solo,
 * para tomar varias fotos seguidas. Fondo oscuro por necesidad del visor (contraste), con los
 * tokens del tema oscuro. Sin cámara o sin permiso ofrece la cámara nativa del teléfono.
 */
export function CameraCapture({ area, onAreaChange, total, ultima, onShot, onClose, onFallback }: {
  area: string
  onAreaChange: (area: string) => void
  total: number
  ultima: Captura | null
  onShot: (foto: Blob) => Promise<void>
  onClose: () => void
  onFallback: () => void
}) {
  const permiso = usePermisoCamara()
  // Sin permiso concedido, la cámara espera a "Continuar"; "Volver a intentar" sube el intento.
  const [solicitada, setSolicitada] = useState(false)
  const [intento, setIntento] = useState(0)
  const { videoRef, estado, linterna, capturar, alternarLinterna } = useCamara(permiso === "granted" || solicitada, intento)
  const vistaPermiso: VistaPermiso | null = !camaraSoportada() || estado === "no-disponible" ? "no-disponible"
    : estado === "lista" ? null
    : permiso === "denied" || estado === "sin-permiso" ? "denegado"
    : permiso === "prompt" && !solicitada ? "explicar"
    : null
  const [destello, setDestello] = useState(false)
  const [aviso, setAviso] = useState("")
  const cerrarRef = useRef<HTMLButtonElement>(null)
  const dialogoRef = useRef<HTMLDivElement>(null)

  // Diálogo a pantalla completa: foco al abrir, Escape cierra y la página de atrás no se desplaza.
  useEffect(() => {
    ;(cerrarRef.current ?? dialogoRef.current)?.focus()
    const alTeclear = (event: KeyboardEvent) => { if (event.key === "Escape") onClose() }
    const overflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    document.addEventListener("keydown", alTeclear)
    return () => {
      document.body.style.overflow = overflow
      document.removeEventListener("keydown", alTeclear)
    }
  }, [onClose])

  const disparar = async () => {
    const foto = await capturar()
    if (!foto) return
    setDestello(true)
    window.setTimeout(() => setDestello(false), DESTELLO_MS)
    await onShot(foto)
    setAviso(`Foto ${total + 1} guardada en ${area}`)
  }

  return createPortal(
    <div ref={dialogoRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Cámara del recorrido"
      className={cn("fixed inset-0 z-50 grid bg-background text-foreground", vistaPermiso ? "grid-rows-1" : "dark grid-rows-[auto_minmax(0,1fr)_auto]")}>
      {/* El video siempre montado: la cámara puede encenderse mientras se ve una pantalla de permiso. */}
      <video ref={videoRef} playsInline muted aria-hidden="true" className={cn("absolute inset-0 size-full object-cover", vistaPermiso && "hidden")} />
      {vistaPermiso ? <CameraPermission vista={vistaPermiso} onClose={onClose} onFallback={onFallback}
        onPrimary={() => vistaPermiso === "explicar" ? setSolicitada(true) : setIntento(n => n + 1)} /> : <>
      {/* Destello breve al disparar; con movimiento reducido no se muestra. */}
      <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0 bg-foreground transition-opacity duration-150 motion-reduce:hidden",
        destello ? "opacity-70" : "opacity-0")} />

      <div className="relative z-10 flex items-center gap-3 px-4 safe-top-content">
        <Button ref={cerrarRef} type="button" variant="outline" size="sm" className="w-(--control-height-sm) shrink-0 px-0" onClick={onClose} aria-label="Cerrar cámara">
          <X aria-hidden="true" />
        </Button>
        <AreaFilter area={area} onChange={onAreaChange} className="min-w-0 flex-1 justify-center" />
        {/* Mismo ancho que Cerrar para que el área quede centrada. */}
        <span aria-hidden="true" className="size-(--control-height-sm) shrink-0" />
      </div>

      <div className="relative z-10 grid place-items-center px-6">
        {estado !== "lista" && <p role="status" className="text-body-md text-muted-foreground">Abriendo la cámara…</p>}
      </div>

      <div className="relative z-10 grid grid-cols-[1fr_auto_1fr] items-center px-6 pt-4 safe-bottom-content">
        <div className="justify-self-start">
          {ultima && <button type="button" onClick={onClose} aria-label={`Ver las ${total} fotos del recorrido`}
            className="grid cursor-pointer justify-items-center gap-1">
            <BlobImage blob={ultima.foto} alt="" className="size-12 rounded-md border border-border bg-muted object-cover" />
            <span className="text-body-sm tabular-nums text-foreground">{total}</span>
          </button>}
        </div>
        {/* Disparador circular por convención de cámara (excepción al radio de 6px de los controles). */}
        <button type="button" onClick={() => void disparar()} disabled={estado !== "lista" || !area}
          aria-label={area ? "Tomar foto" : "Elige el área para tomar fotos"}
          className="size-18 cursor-pointer rounded-full border-4 border-foreground bg-foreground/90 bg-clip-content p-1 transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none" />
        <div className="justify-self-end">
          {linterna.disponible && <Button type="button" variant="outline" size="sm" className="w-(--control-height-sm) px-0" aria-pressed={linterna.encendida}
            aria-label={linterna.encendida ? "Apagar linterna" : "Encender linterna"} onClick={() => void alternarLinterna()}>
            {linterna.encendida ? <Flashlight aria-hidden="true" /> : <FlashlightOff aria-hidden="true" />}
          </Button>}
        </div>
      </div>
      </>}
      <p role="status" className="sr-only">{aviso}</p>
    </div>,
    document.body,
  )
}
