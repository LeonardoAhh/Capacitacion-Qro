import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import { AusenciasPage } from "@/components/content/reclutamiento/ausencias/ausencias-page"

export const metadata: Metadata = {
  title: "Vacaciones y permisos",
  description: "Solicitudes de vacaciones y permisos del equipo de Reclutamiento.",
}

export default function Page() {
  return <Dashboard content={<AusenciasPage />} />
}
