import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import { ReporteComparativa } from "@/components/content/reclutamiento/reporte-diario/reporte-comparativa"
import { RECRUITMENT_REPORT_PATH } from "@/lib/workspace-paths"

export const metadata: Metadata = {
  title: "Comparativa de reportes",
  description: "Ausentismo por trimestre e incidencias de cada mes guardado.",
}

export default function Page() {
  return (
    <Dashboard
      headerTitle="Comparativa"
      headerParents={[{ label: "Reporte diario", href: RECRUITMENT_REPORT_PATH }]}
      content={<ReporteComparativa />}
    />
  )
}
