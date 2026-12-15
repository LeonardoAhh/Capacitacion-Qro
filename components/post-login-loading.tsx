"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { AppTransition, APP_TRANSITION_EXIT_MS, useAppReducedMotion } from "@/components/app-transition"
import { useRole } from "@/lib/hooks"
import { useActiveWorkspace } from "@/lib/hooks/useActiveWorkspace"
import { DESKTOP_QUERY } from "@/lib/hooks/useMediaQuery"
import { supabase } from "@/lib/supabase/client"
import { homeFor, ROLE_POLICIES } from "@/lib/constants/roles"
import { AJUSTES_PARAM } from "@/lib/ajustes"

export function PostLoginLoading() {
  const { role, loading: roleLoading } = useRole()
  const router = useRouter()
  const prefersReducedMotion = useAppReducedMotion()
  const [ultimoEspacio, setWorkspace] = useActiveWorkspace()

  // Solo el login (?acceso) registra el acceso, que Inicio muestra como el anterior; abrir la raíz o
  // un acceso guardado no cuenta como iniciar sesión.
  const [accessSaved, setAccessSaved] = useState(
    () => typeof window === "undefined" || !new URLSearchParams(window.location.search).has("acceso"),
  )
  const navegadoRef = useRef(false)

  useEffect(() => {
    if (accessSaved) return
    void Promise.resolve(supabase.rpc("registrar_acceso")).finally(() => setAccessSaved(true))
  }, [accessSaved])

  // Directo al último espacio que usó la persona, si su rol aún lo tiene; si no, al primero de su
  // rol. Después cambia de espacio desde el selector de la barra lateral. Sin espacios
  // (evaluador), su inicio fijo.
  const destino = useCallback(() => {
    const espacios = ROLE_POLICIES[role].workspaces
    if (!espacios.length) return { espacio: null, ruta: homeFor(role) }
    const espacio = ultimoEspacio && espacios.includes(ultimoEspacio) ? ultimoEspacio : espacios[0]
    return { espacio, ruta: homeFor(role, espacio, { mobile: !window.matchMedia(DESKTOP_QUERY).matches }) }
  }, [role, ultimoEspacio])

  // Con el rol ya resuelto, la página de destino se descarga mientras corre la transición.
  useEffect(() => {
    if (!roleLoading) router.prefetch(destino().ruta)
  }, [roleLoading, router, destino])

  // Con rol y acceso registrado, la transición sale y luego se navega: sin tiempo mínimo.
  const exiting = !roleLoading && accessSaved

  useEffect(() => {
    if (!exiting || navegadoRef.current) return
    const timer = window.setTimeout(() => {
      // Se guarda el espacio aquí, al salir: guardarlo antes reiniciaba esta espera.
      const { espacio, ruta } = destino()
      navegadoRef.current = true
      if (espacio) setWorkspace(espacio)
      // Enlace viejo a /ajustes: el destino abre el modal de Ajustes.
      const conAjustes = new URLSearchParams(window.location.search).has(AJUSTES_PARAM)
      router.replace(conAjustes ? `${ruta}${ruta.includes("?") ? "&" : "?"}${AJUSTES_PARAM}` : ruta)
    }, prefersReducedMotion ? 0 : APP_TRANSITION_EXIT_MS)

    return () => window.clearTimeout(timer)
  }, [exiting, router, prefersReducedMotion, destino, setWorkspace])

  // Un solo mensaje: varios en menos de un segundo se leen como parpadeo.
  return <AppTransition message="Preparando tu espacio…" leaving={exiting} />
}
