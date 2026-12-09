import { redirect } from "next/navigation"
import { RECRUITMENT_TRANSPORT_PATH } from "@/lib/workspace-paths"

// El espacio de Reclutamiento empieza en Rutas.
export default function Page() {
  redirect(RECRUITMENT_TRANSPORT_PATH)
}
