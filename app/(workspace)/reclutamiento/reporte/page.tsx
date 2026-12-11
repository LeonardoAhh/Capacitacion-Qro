import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import { ReporteDiarioPage } from "@/components/content/reclutamiento/reporte-diario/reporte-diario-page"

export const metadata: Metadata = {
  title: "Reporte diario",
  description: "Asistencia e incidencias del mes por día y por área.",
}

export default function Page() {
  return <Dashboard fullWidth fillHeight content={<ReporteDiarioPage />} />
}
