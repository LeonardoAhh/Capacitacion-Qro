import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import { LockersUniformesPage } from "@/components/content/ehs-lockers/lockers-uniformes-page"

export const metadata: Metadata = {
  title: "Lockers y Uniformes",
  description: "Distribución de lockers, tallas de personal y stock de uniformes.",
}

export default function SafetyLockersPage() {
  return <Dashboard fullWidth content={<LockersUniformesPage />} />
}
