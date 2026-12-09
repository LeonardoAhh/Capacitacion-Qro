import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import KanbanContent from "@/components/content/kanban-page"

export const metadata: Metadata = {
  title: "Kanban",
  description: "Tablero de Reclutamiento: vacantes asignadas, responsabilidades y actividades.",
}

export default function Page() {
  return <Dashboard fullWidth content={<KanbanContent tablero="reclutamiento" />} />
}
