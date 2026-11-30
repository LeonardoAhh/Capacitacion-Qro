import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import { WalkCapture } from "@/components/content/walk-capture/walk-capture"

export const metadata: Metadata = {
  title: "Walk Capture",
  description: "Fotos del recorrido de Seguridad e Higiene para convertirlas en hallazgos.",
}

export default function WalkCapturePage() {
  return <Dashboard content={<WalkCapture />} />
}
