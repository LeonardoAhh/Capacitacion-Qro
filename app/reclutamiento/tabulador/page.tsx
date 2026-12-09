import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import { TabuladorPage } from "@/components/content/reclutamiento/tabulador/tabulador-page"

export const metadata: Metadata = {
  title: "Tabulador",
  description: "Sueldo diario y mensual por puesto, sindicalizado y no sindicalizado.",
}

export default function Page() {
  return <Dashboard content={<TabuladorPage />} />
}
