import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import { RutasPage } from "@/components/content/reclutamiento/rutas/rutas-page"

export const metadata: Metadata = {
  title: "Rutas",
  description: "Ocupación de las rutas de transporte por turno y por día, e itinerarios.",
}

export default function Page() {
  return <Dashboard content={<RutasPage />} />
}
