import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import { PerfilPage } from "@/components/content/reclutamiento/perfil/perfil-page"

export const metadata: Metadata = {
  title: "Perfil",
  description: "Onboarding 30-60-90, matriz ILUO y permisos de autorización del equipo de reclutamiento.",
}

export default function Page() {
  return <Dashboard fullWidth content={<PerfilPage />} />
}
