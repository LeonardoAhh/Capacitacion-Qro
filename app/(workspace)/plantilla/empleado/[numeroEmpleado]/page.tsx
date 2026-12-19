import type { Metadata } from "next"
import { EmpleadoRegistrosPage } from "@/components/content/empleado-registros-page"
import { isRegistrosSeccion, REGISTROS_SECCIONES } from "@/components/content/plantilla-paths"
import { HR_EMPLOYEES_PATH } from "@/lib/workspace-paths"

export const metadata: Metadata = {
  title: "Registros del empleado",
}

export default async function EmpleadoRegistrosRoute({
  params,
  searchParams,
}: {
  params: Promise<{ numeroEmpleado: string }>
  searchParams: Promise<{ seccion?: string; origen?: string }>
}) {
  const { numeroEmpleado } = await params
  const { seccion, origen } = await searchParams

  return (
    <EmpleadoRegistrosPage
      key={numeroEmpleado}
      numeroEmpleado={numeroEmpleado}
      seccionInicial={isRegistrosSeccion(seccion) ? seccion : REGISTROS_SECCIONES[0]}
      headerParents={[{ label: "Empleados", href: HR_EMPLOYEES_PATH, back: origen === "empleados" || origen === "plantilla" }]}
    />
  )
}
