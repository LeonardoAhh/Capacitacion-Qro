import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import SettingsPageContent from "@/components/content/settings/settings-page"

export const metadata: Metadata = {
  title: "Ajustes",
}

export default function AjustesPage() {
  return <Dashboard content={<SettingsPageContent />} />
}
