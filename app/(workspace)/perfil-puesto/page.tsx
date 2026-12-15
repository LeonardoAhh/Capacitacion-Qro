import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import { PerfilPuestoPage } from "@/components/content/perfil-puesto-page"
import { PLANTILLA_PATH } from "@/components/content/plantilla-paths"

export const metadata: Metadata = {
  title: "Perfil de Puesto",
}

export default async function PerfilPuestoRoutePage({ searchParams }: { searchParams: Promise<{ empleado?: string; origen?: string }> }) {
  const { empleado, origen } = await searchParams
  return (
    <Dashboard
      headerParents={[{ label: "Plantilla", href: PLANTILLA_PATH, back: origen === "plantilla" }]}
      content={<PerfilPuestoPage key={empleado} numeroEmpleado={empleado ?? null} />}
    />
  )
}
