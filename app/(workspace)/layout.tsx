import type { ReactNode } from "react"
import WorkspaceShell from "@/components/workspace-shell"

// Páginas del espacio de trabajo: el marco (barra lateral, header y main) se conserva entre ellas.
export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return <WorkspaceShell>{children}</WorkspaceShell>
}
