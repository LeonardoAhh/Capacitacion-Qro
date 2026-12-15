import type { ReactNode } from "react"
import { SIDEBAR_ICON_BOX, SIDEBAR_ROW, SIDEBAR_ROW_ACTIVE, SIDEBAR_ROW_BASE, SIDEBAR_ROW_IDLE } from "@/components/sidebar-density"
import { cn } from "@/lib/utils"

/** Clases del renglón de la barra lateral (enlace o botón): misma altura, hover y selección en todos. */
export function sidebarRowClass(active = false, className?: string) {
  return cn(SIDEBAR_ROW_BASE, SIDEBAR_ROW, active ? SIDEBAR_ROW_ACTIVE : SIDEBAR_ROW_IDLE, className)
}

/**
 * Contenido del renglón: ícono en su caja, texto y, opcional, un dato a la derecha (conteo, tema).
 * El ícono toma el color del renglón: atenuado en reposo, primario (text-primary-text) si está activo.
 */
export function SidebarRowContent({ icon, label, aside }: { icon: ReactNode; label: ReactNode; aside?: ReactNode }) {
  return (
    <>
      <span className={cn("relative grid shrink-0 place-items-center", SIDEBAR_ICON_BOX)} aria-hidden="true">{icon}</span>
      <span className="min-w-0 flex-1 truncate text-left">{label}</span>
      {aside}
    </>
  )
}
