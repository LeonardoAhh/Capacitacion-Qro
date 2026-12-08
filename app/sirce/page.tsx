import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import SircePage from "@/components/content/sirce-page"

export const metadata: Metadata = {
  title: "SIRCE",
}

export default function SirceRoutePage() {
  return <Dashboard content={<SircePage />} />
}
