import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import { CandidatosPage } from "@/components/content/reclutamiento/candidatos/candidatos-page"

export const metadata: Metadata = {
  title: "Candidatos",
  description: "Candidatos en proceso, su etapa, cita de entrevista y contratación.",
}

export default function Page() {
  return <Dashboard content={<CandidatosPage />} />
}
