import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import { AsistenteShowcase } from "@/components/content/asistente/asistente-showcase"

export const metadata: Metadata = {
  title: "Asistente",
}

export default function AsistentePage() {
  return <Dashboard fullWidth fillHeight content={<AsistenteShowcase />} />
}
