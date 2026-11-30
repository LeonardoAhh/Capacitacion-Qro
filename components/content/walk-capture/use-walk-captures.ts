"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { comprimirImagen } from "@/lib/imagen/comprimir"
import { almacenLocal } from "@/lib/recorrido/almacen-local"
import { cambiarAreaEnBandeja, cambiarNotaEnBandeja, descartarCapturas, obtenerUsuarioBandeja, subirCaptura } from "@/lib/recorrido/bandeja"
import { MAX_NOTA_CAPTURA, type Captura, type CapturesRepository } from "@/lib/recorrido/capturas"

const CONCURRENCIA_SUBIDA = 3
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
 * Capturas del recorrido: se guardan comprimidas en el teléfono y una cola paralela (3 a la vez)
 * las sube a la bandeja del equipo. Sube al guardar, al cargar, al recuperar señal, al volver
 * la app a primer plano y al reintentar manualmente.
 */
export function useWalkCaptures(repositorio: CapturesRepository = almacenLocal) {
  const [capturas, setCapturas] = useState<Captura[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [guardandoCount, setGuardandoCount] = useState(0)
  const [subiendoIds, setSubiendoIds] = useState<Set<string>>(() => new Set())
  const [fallidas, setFallidas] = useState<Set<string>>(() => new Set())
  const capturasRef = useRef<Captura[]>([])
  const sincronizandoRef = useRef(false)
  const nuevaRondaRef = useRef(false)
  useEffect(() => { capturasRef.current = capturas }, [capturas])

  /** Sube las pendientes en paralelo (hasta 3); si entran más durante la corrida, las recoge al terminar. */
  const sincronizar = useCallback(async (incluirFallidas = true) => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return
    if (sincronizandoRef.current) {
      nuevaRondaRef.current = true
      return
    }
    sincronizandoRef.current = true
    try {
      const omitirEnEstaCorrida = new Set<string>()
      let reintentarFallidas = incluirFallidas
      do {
        nuevaRondaRef.current = false
        // Las más antiguas primero: es el orden en que se tomaron.
        const cola = capturasRef.current
          .filter(captura => captura.estado === "pendiente" && !omitirEnEstaCorrida.has(captura.id))
          .reverse()
        if (!cola.length) break

        let userId: string
        try {
          userId = await obtenerUsuarioBandeja()
        } catch {
          setFallidas(actuales => {
            const siguiente = new Set(actuales)
            for (const captura of cola) siguiente.add(captura.id)
            return siguiente
          })
          break
        }

        if (reintentarFallidas) {
          setFallidas(actuales => {
            const siguiente = new Set(actuales)
            for (const captura of cola) siguiente.delete(captura.id)
            return siguiente
          })
          reintentarFallidas = false
        }

        let indice = 0
        const trabajador = async () => {
          while (indice < cola.length) {
            const candidata = cola[indice++]
            const captura = capturasRef.current.find(actual => actual.id === candidata.id) ?? candidata
            setSubiendoIds(actuales => new Set(actuales).add(captura.id))
            try {
              await subirCaptura(captura, userId)
              const vigente = capturasRef.current.find(actual => actual.id === captura.id)
              if (vigente && (vigente.nota ?? "") !== (captura.nota ?? "")) {
                await cambiarNotaEnBandeja(captura.id, vigente.nota ?? "")
              }
              await repositorio.marcarSubida(captura.id)
              capturasRef.current = capturasRef.current.map(actual =>
                actual.id === captura.id ? { ...actual, estado: "subida" } : actual,
              )
              setCapturas(actuales => actuales.map(actual => actual.id === captura.id ? { ...actual, estado: "subida" } : actual))
              setFallidas(actuales => { const siguiente = new Set(actuales); siguiente.delete(captura.id); return siguiente })
            } catch {
              omitirEnEstaCorrida.add(captura.id)
              setFallidas(actuales => new Set(actuales).add(captura.id))
            } finally {
              setSubiendoIds(actuales => { const siguiente = new Set(actuales); siguiente.delete(captura.id); return siguiente })
            }
          }
        }

        const totalTrabajadores = Math.min(CONCURRENCIA_SUBIDA, cola.length)
        await Promise.all(Array.from({ length: totalTrabajadores }, trabajador))
      } while (nuevaRondaRef.current)
    } finally {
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
        void sincronizar(true)
      })
      .catch(cause => { if (activo) setError(errorDe(cause, "No se pudieron leer las fotos del teléfono.")) })
      .finally(() => { if (activo) setCargando(false) })
    const alRecuperarSenal = () => void sincronizar(true)
    const alVolverFoco = () => { if (!document.hidden) void sincronizar(true) }
    window.addEventListener("online", alRecuperarSenal)
    document.addEventListener("visibilitychange", alVolverFoco)
    return () => {
      activo = false
      window.removeEventListener("online", alRecuperarSenal)
      document.removeEventListener("visibilitychange", alVolverFoco)
    }
  }, [repositorio, sincronizar])

  /** Comprime (si aún no viene comprimida del visor) y guarda la foto con el área elegida. */
  const agregar = useCallback(async (archivo: Blob, area: string, opciones?: { yaComprimida?: boolean }) => {
    setGuardandoCount(n => n + 1)
    try {
      const captura: Captura = {
        id: crypto.randomUUID(),
        tomadaEn: new Date().toISOString(),
        area,
        foto: opciones?.yaComprimida ? archivo : await comprimirImagen(archivo),
        estado: "pendiente",
      }
      await repositorio.agregar(captura)
      capturasRef.current = [captura, ...capturasRef.current]
      setCapturas(capturasRef.current)
    } finally {
      setGuardandoCount(n => Math.max(0, n - 1))
    }
    void sincronizar(false)
  }, [repositorio, sincronizar])

  /** Importa varias fotos de galería de una sola vez con el área activa. */
  const agregarVarias = useCallback(async (archivos: readonly Blob[], area: string) => {
    if (!archivos.length) return
    setGuardandoCount(n => n + 1)
    try {
      const nuevas: Captura[] = []
      for (const archivo of archivos) {
        const captura: Captura = {
          id: crypto.randomUUID(),
          tomadaEn: new Date().toISOString(),
          area,
          foto: await comprimirImagen(archivo),
          estado: "pendiente",
        }
        await repositorio.agregar(captura)
        nuevas.push(captura)
      }
      const ordenadas = nuevas.reverse()
      capturasRef.current = [...ordenadas, ...capturasRef.current]
      setCapturas(capturasRef.current)
    } finally {
      setGuardandoCount(n => Math.max(0, n - 1))
    }
    void sincronizar(false)
  }, [repositorio, sincronizar])

  /** Si ya subió, la corrige también en la bandeja. */
  const cambiarArea = useCallback(async (id: string, area: string) => {
    if (capturasRef.current.find(captura => captura.id === id)?.estado === "subida") await cambiarAreaEnBandeja(id, area)
    await repositorio.cambiarArea(id, area)
    capturasRef.current = capturasRef.current.map(captura => captura.id === id ? { ...captura, area } : captura)
    setCapturas(actuales => actuales.map(captura => captura.id === id ? { ...captura, area } : captura))
  }, [repositorio])

  /** Guarda o actualiza la nota corta (local y, si ya subió, en la bandeja). */
  const cambiarNota = useCallback(async (id: string, nota: string) => {
    const limpia = nota.trim().slice(0, MAX_NOTA_CAPTURA)
    if (capturasRef.current.find(captura => captura.id === id)?.estado === "subida") await cambiarNotaEnBandeja(id, limpia)
    await repositorio.cambiarNota(id, limpia)
    capturasRef.current = capturasRef.current.map(captura => captura.id === id ? { ...captura, nota: limpia } : captura)
    setCapturas(actuales => actuales.map(captura => captura.id === id ? { ...captura, nota: limpia } : captura))
  }, [repositorio])

  /** Si ya subió, la descarta también de la bandeja. */
  const borrar = useCallback(async (id: string) => {
    if (capturasRef.current.find(captura => captura.id === id)?.estado === "subida") await descartarCapturas([id])
    await repositorio.borrar(id)
    capturasRef.current = capturasRef.current.filter(captura => captura.id !== id)
    setCapturas(actuales => actuales.filter(captura => captura.id !== id))
  }, [repositorio])

  const estadoDe = useCallback((captura: Captura): EstadoSubida =>
    captura.estado === "subida" ? "subida"
      : subiendoIds.has(captura.id) ? "subiendo"
      : fallidas.has(captura.id) ? "error"
      : "en-telefono", [subiendoIds, fallidas])

  const reintentar = useCallback(() => sincronizar(true), [sincronizar])

  return {
    capturas,
    cargando,
    error,
    guardando: guardandoCount > 0,
    agregar,
    agregarVarias,
    cambiarArea,
    cambiarNota,
    borrar,
    estadoDe,
    reintentar,
  }
}
