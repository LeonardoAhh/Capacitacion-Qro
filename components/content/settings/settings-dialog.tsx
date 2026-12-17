"use client"

import { useEffect, useState } from "react"
import { Bot, Palette, SlidersHorizontal, UserRound, Users } from "lucide-react"
import { ModalNavLayout } from "@/components/ui/modal-nav-layout"
import { ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import type { SectionNavItem } from "@/components/ui/section-nav-layout"
import { AJUSTES_PARAM, abrirAjustes, cerrarAjustes, useAjustesAbierto, useAjustesSeccionSolicitada, type AjustesSeccion } from "@/lib/ajustes"
import { useRole } from "@/lib/hooks/useRole"
import { AppearanceSettings } from "./AppearanceSettings"
import { AssistantSettings } from "./AssistantSettings"
import { DeveloperSettings } from "./DeveloperSettings"
import { ProfileSettings } from "./ProfileSettings"
import { UsersSettings } from "./UsersSettings"

const SECCIONES: readonly SectionNavItem<AjustesSeccion>[] = [
  { id: "apariencia", label: "Apariencia", icon: Palette },
  { id: "asistente", label: "Asistente", icon: Bot },
  { id: "avanzado", label: "Avanzado", icon: SlidersHorizontal },
  { id: "perfil", label: "Perfil", icon: UserRound },
  { id: "usuarios", label: "Usuarios", icon: Users },
]

/** Ajustes en un modal con apartados a la izquierda; lo abre el botón Ajustes de la barra lateral. */
export function SettingsDialog() {
  const abierto = useAjustesAbierto()
  const seccionSolicitada = useAjustesSeccionSolicitada()
  const { role, isEvaluador } = useRole()
  const [seccion, setSeccion] = useState<AjustesSeccion>("apariencia")
  const [solicitadaPrev, setSolicitadaPrev] = useState<AjustesSeccion | null>(null)
  if (seccionSolicitada && seccionSolicitada !== solicitadaPrev) {
    setSolicitadaPrev(seccionSolicitada)
    setSeccion(seccionSolicitada)
  } else if (!seccionSolicitada && solicitadaPrev !== null) {
    setSolicitadaPrev(null)
  }
  const advanced = role === "dev"

  // Enlace viejo a /ajustes: llega con ?ajustes, abre el modal y limpia la dirección.
  useEffect(() => {
    const url = new URL(window.location.href)
    if (!url.searchParams.has(AJUSTES_PARAM)) return
    url.searchParams.delete(AJUSTES_PARAM)
    window.history.replaceState(window.history.state, "", url)
    abrirAjustes()
  }, [])

  if (isEvaluador) return null

  const secciones = SECCIONES.filter(item => (item.id !== "avanzado" && item.id !== "usuarios") || advanced)
  const activa = secciones.find(item => item.id === seccion)?.id ?? secciones[0].id

  return (
    <ResponsiveShell open={abierto} onClose={cerrarAjustes} size="2xl" title="Ajustes"
      contentClassName="sm:h-(--dialog-tall-max-height)">
      <ModalHeader title="Ajustes" onClose={cerrarAjustes} />
      <ModalNavLayout label="Apartados de ajustes" items={secciones} value={activa} onValueChange={setSeccion}>
        {/* Sin tope de ancho: el contenido usa la columna completa, con el relleno del modal a ambos lados. */}
        {activa === "apariencia" && <AppearanceSettings />}
        {activa === "asistente" && <AssistantSettings />}
        {activa === "perfil" && <ProfileSettings />}
        {activa === "usuarios" && advanced && <UsersSettings />}
        {activa === "avanzado" && advanced && <DeveloperSettings onNavigate={cerrarAjustes} />}
      </ModalNavLayout>
    </ResponsiveShell>
  )
}
