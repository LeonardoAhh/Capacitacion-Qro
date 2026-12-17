import type { Metadata } from "next"
import { FlaskConical } from "lucide-react"
import Dashboard from "@/components/Dashboard"
import { EmptyState } from "@/components/ui/empty-state"

export const metadata: Metadata = {
  title: "Laboratorio",
  description: "Espacio para probar ideas con datos de ejemplo.",
}

export default function Page() {
  return (
    <Dashboard
      content={
        <EmptyState
          icon={<FlaskConical className="size-6 text-muted-foreground" aria-hidden="true" />}
          title="Sin pruebas todavía"
          description="Aquí aparecerán las ideas que se prueben con datos de ejemplo."
        />
      }
    />
  )
}
