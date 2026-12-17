import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import ReglasPromocionContent from "@/components/content/reglas-promocion"
import { PROMOCIONES_PATH } from "@/lib/workspace-paths"

export const metadata: Metadata = {
  title: "Reglas de promoción",
}

export default function ReglasPromocionPage() {
  return (
    <Dashboard
      headerParents={[{ label: "Categorías", href: PROMOCIONES_PATH }]}
      content={<ReglasPromocionContent />}
    />
  )
}
