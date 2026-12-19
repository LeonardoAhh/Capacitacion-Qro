import { redirect } from "next/navigation"
import { HR_DASHBOARD_PATH } from "@/lib/workspace-paths"

export default function Page() {
  redirect(HR_DASHBOARD_PATH)
}
