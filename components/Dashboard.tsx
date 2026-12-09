"use client"

import { useContext, useLayoutEffect, type ReactNode, ViewTransition } from "react"
import type { HeaderCrumb } from "@/components/header"
import { ConfigPaginaContext } from "@/components/workspace-shell"
import { cn } from "@/lib/utils"

interface DashboardProps {
  content?: ReactNode
  headerTitle?: string
  /** Niveles anteriores de la ruta del header (p. ej. Plantilla › Puestos). */
  headerParents?: readonly HeaderCrumb[]
  fullWidth?: boolean
  /** Desde lg, el contenido ocupa exactamente el alto del panel (vistas de una sola pantalla, p. ej. calendarios). */
  fillHeight?: boolean
}

/**
 * Contenido de una página del espacio de trabajo. El marco (barra lateral, header y main) es
 * WorkspaceShell, en el layout de (workspace): aquí solo se le dice el título, la ruta, el ancho y el
 * alto que pide esta página, antes de pintar.
 */
export default function Dashboard({ content, headerTitle, headerParents, fullWidth = false, fillHeight = false }: DashboardProps) {
  const configurar = useContext(ConfigPaginaContext)
  if (!configurar) throw new Error("Dashboard va dentro del layout de (workspace)")
  const clave = JSON.stringify(headerParents ?? null)

  useLayoutEffect(() => {
    configurar({ headerTitle, headerParents: clave === "null" ? undefined : JSON.parse(clave), fullWidth, fillHeight })
  }, [configurar, headerTitle, clave, fullWidth, fillHeight])

  return (
    // Al cambiar de página, la anterior se desvanece rápido (pagina-sale, globals.css) mientras la
    // nueva sube y aparece (page-enter): un fundido cruzado. Header y barra no se mueven.
    <ViewTransition enter="none" exit="pagina-sale" default="none">
      <div className={cn("page-enter min-w-0 space-y-6 dense:space-y-4", fillHeight && "lg:flex lg:min-h-0 lg:flex-1 lg:flex-col")}>
        {content}
      </div>
    </ViewTransition>
  )
}
