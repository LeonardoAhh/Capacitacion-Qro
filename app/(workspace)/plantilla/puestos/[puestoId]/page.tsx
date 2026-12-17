import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import { CapPuestoCursosPage } from "@/components/content/cap-puesto-cursos-page"
import { PLANTILLA_PUESTOS_PATH } from "@/components/content/plantilla-paths"
import { PLANTILLA_PATH } from "@/lib/workspace-paths"

export const metadata: Metadata = {
  title: "Cursos del puesto",
}

export default async function PuestoCursosRoute({
  params,
  searchParams,
}: {
  params: Promise<{ puestoId: string }>
  searchParams: Promise<{ origen?: string }>
}) {
  const { puestoId } = await params
  const { origen } = await searchParams

  return (
    <Dashboard
      headerTitle="Cursos del puesto"
      headerParents={[
        { label: "Plantilla", href: PLANTILLA_PATH },
        { label: "Puestos", href: PLANTILLA_PUESTOS_PATH, back: origen === "plantilla" },
      ]}
      content={<CapPuestoCursosPage key={puestoId} puestoId={puestoId} />}
    />
  )
}
