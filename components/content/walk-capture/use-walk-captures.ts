"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { comprimirImagen } from "@/lib/imagen/comprimir"
import { almacenLocal } from "@/lib/recorrido/almacen-local"
import { cambiarAreaEnBandeja, descartarCapturas, subirCaptura } from "@/lib/recorrido/bandeja"
import type { Captura, CapturesRepository } from "@/lib/recorrido/capturas"

const errorDe = (cause: unknown, fallback: string) => cause instanceof Error ? cause.message : fallback

/** Inicio de hoy (local) en ISO: las fotos subidas de días anteriores ya no se guardan en el teléfono. */
const inicioDeHoy = () => {
  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  return hoy.toISOString()
}

/** Estado de subida que ve la persona en cada miniatura. */
export type EstadoSubida = "en-telefono" | "subiendo" | "subida" | "error"

/**
 * Capturas del recorrido: se guardan comprimidas en el teléfono y una cola las sube a la
 * bandeja del equipo. Sube al guardar, al cargar, al recuperar señal y al reintentar.
 */
export function useWalkCaptures(repositorio: CapturesRepository = almacenLocal) {
  const [capturas, setCapturas] = useState<Captura[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [subiendo, setSubiendo] = useState<string | null>(null)
  const [fallidas, setFallidas] = useState<Set<string>>(() => new Set())
  const capturasRef = useRef<Captura[]>([])
  const sincronizandoRef = useRef(false)
  useEffect(() => { capturasRef.current = capturas }, [capturas])

  /** Sube las pendientes una por una; si una falla, la marca y sigue con las demás. */
  const sincronizar = useCallback(async () => {
    if (sincronizandoRef.current || (typeof navigator !== "undefined" && !navigator.onLine)) return
    sincronizandoRef.current = true
    try {
      // Las más antiguas primero: es el orden en que se tomaron.
      const pendientes = capturasRef.current.filter(captura => captura.estado === "pendiente").reverse()
      for (const captura of pendientes) {
        setSubiendo(captura.id)
        try {
          await subirCaptura(captura)
          await repositorio.marcarSubida(captura.id)
          setCapturas(actuales => actuales.map(actual => actual.id === captura.id ? { ...actual, estado: "subida" } : actual))
          setFallidas(actuales => { const siguiente = new Set(actuales); siguiente.delete(captura.id); return siguiente })
        } catch {
          setFallidas(actuales => new Set(actuales).add(captura.id))
        }
      }
    } finally {
      setSubiendo(null)
      sincronizandoRef.current = false
    }
  }, [repositorio])

  useEffect(() => {
    let activo = true
    repositorio.purgarSubidas(inicioDeHoy())
      .catch(() => undefined)
      .then(() => repositorio.listar())
      .then(lista => {
        if (!activo) return
        capturasRef.current = lista
        setCapturas(lista)
        void sincronizar()
      })
      .catch(cause => { if (activo) setError(errorDe(cause, "No se pudieron leer las fotos del teléfono.")) })
      .finally(() => { if (activo) setCargando(false) })
    const alRecuperarSenal = () => void sincronizar()
    window.addEventListener("online", alRecuperarSenal)
    return () => {
      activo = false
      window.removeEventListener("online", alRecuperarSenal)
    }
  }, [repositorio, sincronizar])

  /** Comprime y guarda la foto con el área elegida; la hora es la del momento de la toma. */
  const agregar = useCallback(async (archivo: Blob, area: string) => {
    setGuardando(true)
    try {
      const captura: Captura = {
        id: crypto.randomUUID(),
        tomadaEn: new Date().toISOString(),
        area,
        foto: await comprimirImagen(archivo),
        estado: "pendiente",
      }
      await repositorio.agregar(captura)
      capturasRef.current = [captura, ...capturasRef.current]
      setCapturas(capturasRef.current)
    } finally {
      setGuardando(false)
    }
    void sincronizar()
  }, [repositorio, sincronizar])

  /** Si ya subió, la corrige también en la bandeja. */
  const cambiarArea = useCallback(async (id: string, area: string) => {
    if (capturasRef.current.find(captura => captura.id === id)?.estado === "subida") await cambiarAreaEnBandeja(id, area)
    await repositorio.cambiarArea(id, area)
    setCapturas(actuales => actuales.map(captura => captura.id === id ? { ...captura, area } : captura))
  }, [repositorio])

  /** Si ya subió, la descarta también de la bandeja. */
  const borrar = useCallback(async (id: string) => {
    if (capturasRef.current.find(captura => captura.id === id)?.estado === "subida") await descartarCapturas([id])
    await repositorio.borrar(id)
    setCapturas(actuales => actuales.filter(captura => captura.id !== id))
  }, [repositorio])

  const estadoDe = useCallback((captura: Captura): EstadoSubida =>
    captura.estado === "subida" ? "subida"
      : subiendo === captura.id ? "subiendo"
      : fallidas.has(captura.id) ? "error"
      : "en-telefono", [subiendo, fallidas])

  return { capturas, cargando, error, guardando, agregar, cambiarArea, borrar, estadoDe, reintentar: sincronizar }
}
