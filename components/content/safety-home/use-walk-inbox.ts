"use client"

import { useCallback, useEffect, useState } from "react"
import { listarBandeja, type CapturaBandeja } from "@/lib/recorrido/bandeja"
import { describeSupabaseError } from "@/lib/supabase/errors"

/** Fotos del recorrido pendientes de todo el equipo (la pestaña muestra su número). */
export function useWalkInbox(enabled: boolean) {
  const [capturas, setCapturas] = useState<CapturaBandeja[]>([])
  const [cargando, setCargando] = useState(enabled)
  const [error, setError] = useState<string | null>(null)

  const recargar = useCallback(async () => {
    try {
      setCapturas(await listarBandeja())
      setError(null)
    } catch (cause) {
      setError(describeSupabaseError(cause, "No se pudieron cargar las fotos del recorrido"))
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    if (!enabled) return
    let activo = true
    listarBandeja()
      .then(lista => { if (activo) { setCapturas(lista); setError(null) } })
      .catch(cause => { if (activo) setError(describeSupabaseError(cause, "No se pudieron cargar las fotos del recorrido")) })
      .finally(() => { if (activo) setCargando(false) })
    return () => { activo = false }
  }, [enabled])

  return { capturas, cargando, error, recargar }
}
