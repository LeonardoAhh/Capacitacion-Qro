"use client"

import { useEffect, useState } from "react"
import type { PulsoAsistenteResponse } from "@/app/api/asistente/pulso/route"

const CACHE_TTL_MS = 180_000
let cachedPulso: { userId: string; data: PulsoAsistenteResponse; at: number } | null = null

/** Obtiene y guarda en caché breve el pulso operativo para el saludo y globos flotantes. */
export function usePulsoAsistente(userId: string | undefined, enabled: boolean): PulsoAsistenteResponse | null {
  const [fetched, setFetched] = useState<{ userId: string; data: PulsoAsistenteResponse } | null>(null)

  // La caché se muestra mientras llega la versión nueva: la vigencia solo decide si se vuelve a pedir.
  const enCache = userId && cachedPulso?.userId === userId ? cachedPulso.data : null

  useEffect(() => {
    if (!enabled || !userId) return
    if (cachedPulso && cachedPulso.userId === userId && Date.now() - cachedPulso.at < CACHE_TTL_MS) return

    const controller = new AbortController()
    fetch("/api/asistente/pulso", { signal: controller.signal })
      .then(res => (res.ok ? (res.json() as Promise<PulsoAsistenteResponse>) : null))
      .then(json => {
        if (!json) return
        cachedPulso = { userId, data: json, at: Date.now() }
        setFetched({ userId, data: json })
      })
      .catch(() => {
        // Silencioso: el saludo y los globos caen al texto contextual base.
      })

    return () => controller.abort()
  }, [enabled, userId])

  if (!userId) return null
  return fetched?.userId === userId ? fetched.data : enCache
}
