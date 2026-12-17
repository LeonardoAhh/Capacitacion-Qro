import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import { ExamenHojaRespuestasPage } from "@/components/content/examen-hoja-respuestas-page"
import { EXAMENES_HISTORIAL_HREF } from "@/components/content/examenes-tabs"
import { EXAMENES_PATH } from "@/lib/workspace-paths"

export const metadata: Metadata = {
  title: "Hoja de respuestas",
}

export default async function ExamenHojaRespuestasRoute({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params

  return (
    <Dashboard
      headerTitle="Hoja de respuestas"
      headerParents={[{ label: "Exámenes", href: EXAMENES_PATH }, { label: "Historial", href: EXAMENES_HISTORIAL_HREF }]}
      content={<ExamenHojaRespuestasPage key={id} id={id} />}
    />
  )
}
