import type { Metadata } from "next"
import { CapMatrizPage } from "@/components/content/cap-matriz-page"

export const metadata: Metadata = {
  title: "Matriz de capacitación",
}

export default async function MatrizCapacitacionRoute({
  params,
  searchParams,
}: {
  params: Promise<{ empleadoId: string }>
  searchParams: Promise<{ origen?: string }>
}) {
  const { empleadoId } = await params
  const { origen } = await searchParams

  return (
    <CapMatrizPage key={empleadoId} empleadoId={empleadoId} headerTitleBack={origen === "plantilla"} />
  )
}
