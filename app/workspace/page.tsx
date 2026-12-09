import { redirect } from "next/navigation"

// Ruta anterior de la elección de espacio: los accesos guardados (favoritos, PWA) pasan por la
// entrada, que lleva directo al último espacio usado.
export default function LegacyWorkspacePage() {
  redirect("/auth/redirect")
}
