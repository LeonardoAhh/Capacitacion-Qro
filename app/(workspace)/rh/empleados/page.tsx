import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import CapacitacionContent from "@/components/content/capacitacion"

export const metadata: Metadata = {
  title: "Empleados",
}

export default function EmpleadosPage() {
  return <Dashboard content={<CapacitacionContent mode="empleados" />} />
}
