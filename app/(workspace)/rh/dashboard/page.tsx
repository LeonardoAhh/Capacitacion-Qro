import type { Metadata } from "next"
import Dashboard from "@/components/Dashboard"
import DashboardHome from "@/components/dashboard-home"

export const metadata: Metadata = {
  title: "Dashboard",
}

export default function HrDashboardPage() {
  return <Dashboard content={<DashboardHome />} />
}
