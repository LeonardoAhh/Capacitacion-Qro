import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import { CapPuestoCursosPage } from "@/components/content/cap-puesto-cursos-page"
import { PLANTILLA_PUESTOS_PATH } from "@/components/content/plantilla-paths"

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
      headerTitleHref={PLANTILLA_PUESTOS_PATH}
      headerTitleHrefLabel="Volver a puestos"
      headerTitleBack={origen === "plantilla"}
      content={<CapPuestoCursosPage key={puestoId} puestoId={puestoId} />}
    />
  )
}
