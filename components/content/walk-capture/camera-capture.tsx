"use client"

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Flashlight, FlashlightOff, Mic, MicOff, StickyNote, X } from "lucide-react"
import { BlobImage } from "@/components/ui/blob-image"
import { Button } from "@/components/ui/button"
import { notify } from "@/lib/notify"
import { cn } from "@/lib/utils"
import type { Captura } from "@/lib/recorrido/capturas"
import { AreaFilter } from "./area-filter"
import { CameraPermission, type VistaPermiso } from "./camera-permission"
import { camaraSoportada, useCamara, usePermisoCamara } from "./use-camara"
import { useDictado } from "./use-dictado"
import { Pista } from "@/components/ui/tooltip"

const DESTELLO_MS = 150

/**
 * Visor propio a pantalla completa: la cámara se queda abierta y cada disparo se encola sin
 * bloquear el siguiente, para tomar varias fotos seguidas caminando. El selector de área y el
 * dictado opcional viven en la zona del pulgar. Sin cámara o sin permiso ofrece la nativa.
 */
export function CameraCapture({ area, onAreaChange, total, ultima, onShot, onNote, onClose, onFallback }: {
  area: string
  onAreaChange: (area: string) => void
  total: number
  ultima: Captura | null
  onShot: (foto: Blob) => Promise<void>
  onNote: (id: string, nota: string) => void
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
  const ultimaRef = useRef<Captura | null>(ultima)
  useEffect(() => { ultimaRef.current = ultima }, [ultima])

  const dictado = useDictado({
    onFinal: (texto) => {
      const objetivo = ultimaRef.current
      if (!objetivo) return
      const previa = (objetivo.nota ?? "").trim()
      const combinada = previa ? `${previa}. ${texto}` : texto
      onNote(objetivo.id, combinada)
      setAviso(`Nota guardada: ${texto}`)
    },
    onError: (mensaje) => notify.error(mensaje),
  })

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
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(15)
    }
    setAviso(`Foto ${total + 1} guardada en ${area}`)
    // El guardado en IndexedDB y la subida corren en segundo plano para permitir ráfagas sin bloqueo.
    void onShot(foto)
  }

  const textoNota = dictado.escuchando
    ? (dictado.parcial || "Escuchando…")
    : (ultima?.nota?.trim() ?? "")

  return createPortal(
    <div ref={dialogoRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Cámara del recorrido"
      className={cn("fixed inset-0 z-50 grid bg-background text-foreground", vistaPermiso ? "grid-rows-1" : "dark grid-rows-[auto_minmax(0,1fr)_auto]")}>
      {/* El video siempre montado: la cámara puede encenderse mientras se ve una pantalla de permiso. */}
      <video ref={videoRef} playsInline muted aria-hidden="true" className={cn("absolute inset-0 size-full object-cover", vistaPermiso && "hidden")} />
      {vistaPermiso ? <CameraPermission vista={vistaPermiso} onClose={onClose} onFallback={onFallback}
        onPrimary={() => vistaPermiso === "explicar" ? setSolicitada(true) : setIntento(n => n + 1)} /> : <>
      {/* Destello breve al disparar; con movimiento reducido no se muestra. */}
      <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0 bg-foreground transition-opacity duration-(--motion-fast-duration) motion-reduce:hidden",
        destello ? "opacity-70" : "opacity-0")} />

      <div className="relative z-10 flex items-center justify-between gap-3 px-4 safe-top-content">
        <Button ref={cerrarRef} type="button" variant="outline" size="sm" className="w-(--control-height-sm) shrink-0 px-0" onClick={onClose} aria-label="Cerrar cámara">
          <X aria-hidden="true" />
        </Button>
        {linterna.disponible && (
          <Button type="button" variant="outline" size="sm" className="w-(--control-height-sm) shrink-0 px-0" aria-pressed={linterna.encendida}
            aria-label={linterna.encendida ? "Apagar linterna" : "Encender linterna"} onClick={() => void alternarLinterna()}>
            {linterna.encendida ? <Flashlight aria-hidden="true" /> : <FlashlightOff aria-hidden="true" />}
          </Button>
        )}
      </div>

      <div className="relative z-10 grid place-items-center px-6">
        {estado !== "lista" && <p role="status" className="text-body-md text-muted-foreground">Abriendo la cámara…</p>}
      </div>

      {/* Zona del pulgar: nota breve, cambio de área y disparador para operar a una mano. */}
      <div className="relative z-10 space-y-3 px-6 pt-3 safe-bottom-content">
        {textoNota && (
          <div className="mx-auto flex max-w-sm items-center justify-center gap-2 rounded-md border border-border bg-card px-3 py-1.5 text-body-sm text-foreground">
            {dictado.escuchando
              ? <Mic className="size-3.5 shrink-0 text-destructive" aria-hidden="true" />
              : <StickyNote className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}
            <span className="truncate">{textoNota}</span>
          </div>
        )}
        <AreaFilter area={area} onChange={onAreaChange} className="justify-center" />
        <div className="grid grid-cols-[1fr_auto_1fr] items-center">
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
            className="size-18 cursor-pointer rounded-full border-4 border-foreground bg-foreground bg-clip-content p-1 transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none" />
          <div className="justify-self-end">
            {dictado.soportado && ultima && (
              <Pista texto={dictado.escuchando ? "Detener dictado" : "Dictar nota"}><Button
                type="button"
                variant={dictado.escuchando ? "destructive" : "outline"}
                size="sm"
                className="w-(--control-height-sm) px-0"
                aria-pressed={dictado.escuchando}
                aria-label={dictado.escuchando ? "Detener dictado" : "Dictar nota para la última foto"}
                onClick={dictado.alternar}
              >
                {dictado.escuchando ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}
              </Button></Pista>
            )}
          </div>
        </div>
      </div>
      </>}
      <p role="status" className="sr-only">{aviso}</p>
    </div>,
    document.body,
  )
}
