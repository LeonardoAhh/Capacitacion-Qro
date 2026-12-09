import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import { IndicadoresPage } from "@/components/content/reclutamiento/indicadores/indicadores-page"

export const metadata: Metadata = {
  title: "Indicadores del reclutador",
  description: "Contrataciones por reclutador y semana, meta mensual y retención.",
}

export default function Page() {
  return <Dashboard content={<IndicadoresPage />} />
}
