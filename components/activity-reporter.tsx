"use client"

import { useEffect } from "react"
import { supabase } from "@/lib/supabase/client"
import { useUser } from "@/lib/hooks/useUser"
import { AVISO_ACTIVIDAD_MS, VERSION_APP } from "@/lib/version-app"

/**
 * Mientras hay sesión y la pestaña está a la vista, avisa a la base que la cuenta sigue activa y con
 * qué versión (Ajustes › Usuarios). Al abrir, al volver a la pestaña y cada pocos minutos. Sin
 * conexión o con la pestaña oculta no avisa: así "conectado" quiere decir que la está usando.
 */
export function ActivityReporter() {
  const { user } = useUser()
  const userId = user?.id

  useEffect(() => {
    if (!userId) return
    const avisar = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return
      // Si falla, el siguiente aviso lo vuelve a intentar; no interrumpe a nadie.
      void Promise.resolve(supabase.rpc("registrar_actividad", { p_version: VERSION_APP })).catch(() => {})
    }
    avisar()
    const intervalo = window.setInterval(avisar, AVISO_ACTIVIDAD_MS)
    document.addEventListener("visibilitychange", avisar)
    return () => {
      window.clearInterval(intervalo)
      document.removeEventListener("visibilitychange", avisar)
    }
  }, [userId])

  return null
}
