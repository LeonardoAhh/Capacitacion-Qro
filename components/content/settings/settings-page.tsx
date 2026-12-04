"use client"

import { useState } from "react"
import { Palette, SlidersHorizontal, UserRound, Users } from "lucide-react"
import { SectionNavLayout, type SectionNavItem } from "@/components/ui/section-nav-layout"
import { useRole } from "@/lib/hooks/useRole"
import { AppearanceSettings } from "./AppearanceSettings"
import { DeveloperSettings } from "./DeveloperSettings"
import { ProfileSettings } from "./ProfileSettings"
import { UsersSettings } from "./UsersSettings"

type Seccion = "apariencia" | "avanzado" | "perfil" | "usuarios"

const SECCIONES: readonly SectionNavItem<Seccion>[] = [
  { id: "apariencia", label: "Apariencia", icon: Palette },
  { id: "avanzado", label: "Avanzado", icon: SlidersHorizontal },
  { id: "perfil", label: "Perfil", icon: UserRound },
  { id: "usuarios", label: "Usuarios", icon: Users },
]

/** Página de ajustes con navegación lateral en escritorio y selector en pantallas menores. */
export default function SettingsPageContent() {
  const { role } = useRole()
  const [seccion, setSeccion] = useState<Seccion>("apariencia")
  const advanced = role === "dev"

  const secciones = SECCIONES.filter(item => (item.id !== "avanzado" && item.id !== "usuarios") || advanced)
  const activa = secciones.find(item => item.id === seccion)?.id ?? secciones[0].id

  return (
    <SectionNavLayout
      label="Apartados de ajustes"
      items={secciones}
      value={activa}
      onValueChange={setSeccion}
    >
      <div className="max-w-3xl">
        {activa === "apariencia" && <AppearanceSettings />}
        {activa === "perfil" && <ProfileSettings />}
        {activa === "usuarios" && advanced && <UsersSettings />}
        {activa === "avanzado" && advanced && <DeveloperSettings />}
      </div>
    </SectionNavLayout>
  )
}
