import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import { ConteoInventario } from "@/components/content/ehs-lockers/conteo-inventario"
import { SAFETY_LOCKERS_PATH } from "@/lib/workspace-paths"

export const metadata: Metadata = {
  title: "Contar inventario",
  description: "Conteo físico y entrada de mercancía del stock de uniformes, desde el celular.",
}

export default function ConteoInventarioPage() {
  return <Dashboard headerTitle="Contar inventario" headerParents={[{ label: "Lockers y Uniformes", href: SAFETY_LOCKERS_PATH }]} content={<ConteoInventario />} />
}
