import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import { VacantesPage } from "@/components/content/reclutamiento/vacantes/vacantes-page"

export const metadata: Metadata = {
  title: "Vacantes",
  description: "Puestos con falta de personal contra la plantilla autorizada.",
}

export default function Page() {
  return <Dashboard content={<VacantesPage />} />
}
