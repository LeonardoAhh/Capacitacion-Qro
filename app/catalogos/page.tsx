import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import Catalogos from "@/components/content/catalogos/catalogos"

export const metadata: Metadata = { title: "Catálogos de la organización" }

export default function CatalogosPage() {
  return <Dashboard content={<Catalogos />} />
}
