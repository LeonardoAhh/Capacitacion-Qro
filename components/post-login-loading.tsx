"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { AppTransition, APP_TRANSITION_EXIT_MS, APP_TRANSITION_MIN_MS, useAppReducedMotion } from "@/components/app-transition"
import { useRole } from "@/lib/hooks"
import { useActiveWorkspace } from "@/lib/hooks/useActiveWorkspace"
import { DESKTOP_QUERY } from "@/lib/hooks/useMediaQuery"
import { supabase } from "@/lib/supabase/client"
import { homeFor, ROLE_POLICIES } from "@/lib/constants/roles"

export function PostLoginLoading() {
  const { role, loading: roleLoading } = useRole()
  const router = useRouter()
  const prefersReducedMotion = useAppReducedMotion()
  const [ultimoEspacio, setWorkspace] = useActiveWorkspace()

  const [ready, setReady] = useState(false)
  const [accessSaved, setAccessSaved] = useState(false)

  // Registra el inicio de sesión (Inicio muestra el anterior). Si falla, igual se continúa.
  useEffect(() => {
    void Promise.resolve(supabase.rpc("registrar_acceso")).finally(() => setAccessSaved(true))
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), prefersReducedMotion ? 0 : APP_TRANSITION_MIN_MS)
    return () => window.clearTimeout(timer)
  }, [prefersReducedMotion])

  // Con rol, tiempo mínimo y acceso registrado, la transición sale y luego se navega.
  const exiting = !roleLoading && ready && accessSaved

  useEffect(() => {
    if (!exiting) return

    // Directo al último espacio que usó la persona, si su rol aún lo tiene; si no, al primero de su
    // rol. Después cambia de espacio desde el selector de la barra lateral. Sin espacios
    // (evaluador), su inicio fijo.
    const espacios = ROLE_POLICIES[role].workspaces
    let destination = homeFor(role)
    if (espacios.length) {
      const espacio = ultimoEspacio && espacios.includes(ultimoEspacio) ? ultimoEspacio : espacios[0]
      setWorkspace(espacio)
      destination = homeFor(role, espacio, { mobile: !window.matchMedia(DESKTOP_QUERY).matches })
    }
    const timer = window.setTimeout(() => {
      router.replace(destination)
    }, prefersReducedMotion ? 0 : APP_TRANSITION_EXIT_MS)

    return () => window.clearTimeout(timer)
  }, [exiting, role, router, prefersReducedMotion, ultimoEspacio, setWorkspace])

  const statusLabel = roleLoading ? "Verificando acceso…" : ready ? "Redirigiendo…" : "Preparando tu espacio de trabajo…"

  return <AppTransition message={statusLabel} leaving={exiting} />
}
