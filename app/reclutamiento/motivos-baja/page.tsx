import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import { MotivosBajaPage } from "@/components/content/reclutamiento/motivos-baja/motivos-baja-page"

export const metadata: Metadata = {
  title: "Motivos de baja",
  description: "Bajas por mes, distribución por tipo y motivo de cada baja.",
}

export default function Page() {
  return <Dashboard content={<MotivosBajaPage />} />
}
