"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { IMAGEN_CALIDAD_JPEG, IMAGEN_LADO_MAXIMO } from "@/lib/imagen/comprimir"

export type EstadoCamara = "iniciando" | "lista" | "sin-permiso" | "no-disponible"

/** La linterna no está en los tipos de TypeScript: solo Chrome en Android la expone. */
type ConLinterna = MediaTrackCapabilities & { torch?: boolean }
type BloqueoPantalla = { release: () => Promise<void> }
type NavigatorConWakeLock = Navigator & { wakeLock?: { request: (type: "screen") => Promise<BloqueoPantalla> } }

/** El navegador puede abrir la cámara (https y API presente). */
export function camaraSoportada(): boolean {
  return typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia)
}

export type PermisoCamara = "consultando" | "prompt" | "granted" | "denied"

/**
 * Permiso de cámara del sitio, sin pedirlo. Si el navegador no permite consultarlo, se trata
 * como "prompt": se muestra la explicación antes de pedir la cámara.
 */
export function usePermisoCamara() {
  const [permiso, setPermiso] = useState<PermisoCamara>("consultando")
  useEffect(() => {
    let estado: PermissionStatus | null = null
    let activo = true
    const actualizar = () => { if (activo && estado) setPermiso(estado.state) }
    const consulta = navigator.permissions?.query({ name: "camera" as PermissionName })
    if (!consulta) {
      queueMicrotask(() => { if (activo) setPermiso("prompt") })
    } else {
      consulta.then(resultado => {
        estado = resultado
        actualizar()
        resultado.addEventListener("change", actualizar)
      }).catch(() => { if (activo) setPermiso("prompt") })
    }
    return () => {
      activo = false
      estado?.removeEventListener("change", actualizar)
    }
  }, [])
  return permiso
}

/**
 * Cámara trasera en vivo para el visor propio. Se enciende solo con `activa` (con permiso o
 * tras "Continuar"), mantiene la pantalla despierta mientras se camina, se apaga al desmontar
 * y al ocultar la pestaña, y se vuelve a encender al regresar. `intento` la reintenta.
 */
export function useCamara(activa: boolean, intento = 0) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const wakeLockRef = useRef<BloqueoPantalla | null>(null)
  const [estado, setEstado] = useState<EstadoCamara>(() => camaraSoportada() ? "iniciando" : "no-disponible")
  const [linterna, setLinterna] = useState({ disponible: false, encendida: false })

  useEffect(() => {
    if (!activa || !camaraSoportada()) return
    let cancelada = false

    const soltarPantalla = () => {
      const actual = wakeLockRef.current
      wakeLockRef.current = null
      void actual?.release().catch(() => undefined)
    }

    const mantenerPantalla = () => {
      const wl = (navigator as NavigatorConWakeLock).wakeLock
      if (!wl || document.hidden || wakeLockRef.current) return
      void wl.request("screen")
        .then(sentinel => {
          if (cancelada || document.hidden) { void sentinel.release().catch(() => undefined); return }
          wakeLockRef.current = sentinel
        })
        .catch(() => undefined)
    }

    const detener = () => {
      soltarPantalla()
      streamRef.current?.getTracks().forEach(track => track.stop())
      streamRef.current = null
    }

    const iniciar = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        })
        if (cancelada || document.hidden) {
          stream.getTracks().forEach(track => track.stop())
          return
        }
        streamRef.current = stream
        const video = videoRef.current
        if (video) {
          video.srcObject = stream
          await video.play().catch(() => undefined)
        }
        const capacidades = stream.getVideoTracks()[0]?.getCapabilities?.() as ConLinterna | undefined
        setLinterna({ disponible: Boolean(capacidades?.torch), encendida: false })
        setEstado("lista")
        mantenerPantalla()
      } catch (cause) {
        if (cancelada) return
        setEstado(cause instanceof DOMException && cause.name === "NotAllowedError" ? "sin-permiso" : "no-disponible")
      }
    }

    const alCambiarVisibilidad = () => {
      if (document.hidden) detener()
      else if (!streamRef.current) void iniciar()
    }

    void iniciar()
    document.addEventListener("visibilitychange", alCambiarVisibilidad)
    return () => {
      cancelada = true
      document.removeEventListener("visibilitychange", alCambiarVisibilidad)
      detener()
    }
  }, [activa, intento])

  /** Cuadro actual del visor ya escalado y comprimido en un solo paso (sin re-codificar al guardar). */
  const capturar = useCallback(async (): Promise<Blob | null> => {
    const video = videoRef.current
    if (!video || !video.videoWidth) return null
    const escala = Math.min(1, IMAGEN_LADO_MAXIMO / Math.max(video.videoWidth, video.videoHeight))
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(video.videoWidth * escala)
    canvas.height = Math.round(video.videoHeight * escala)
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height)
    return new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", IMAGEN_CALIDAD_JPEG))
  }, [])

  const alternarLinterna = useCallback(async () => {
    const track = streamRef.current?.getVideoTracks()[0]
    if (!track || !linterna.disponible) return
    const encendida = !linterna.encendida
    await track.applyConstraints({ advanced: [{ torch: encendida } as MediaTrackConstraintSet] })
    setLinterna(actual => ({ ...actual, encendida }))
  }, [linterna])

  return { videoRef, estado, linterna, capturar, alternarLinterna }
}
