import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import { PerfilPuestoPage } from "@/components/content/perfil-puesto-page"
import { HR_EMPLOYEES_PATH } from "@/lib/workspace-paths"

export const metadata: Metadata = {
  title: "Perfil de Puesto",
}

export default async function PerfilPuestoRoutePage({ searchParams }: { searchParams: Promise<{ empleado?: string; origen?: string }> }) {
  const { empleado, origen } = await searchParams
  return (
    <Dashboard
      headerParents={[{ label: "Empleados", href: HR_EMPLOYEES_PATH, back: origen === "empleados" || origen === "plantilla" }]}
      content={<PerfilPuestoPage key={empleado} numeroEmpleado={empleado ?? null} />}
    />
  )
}
