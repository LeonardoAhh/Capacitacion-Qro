import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * Títulos sin mayúsculas: las mayúsculas (text-eyebrow uppercase) quedan solo para rótulos de
 * plano (encabezados de tabla y de columna, cajetín y datos de un indicador).
 */

/** Título de una sección de la página o de un panel; un conteo puede ir al lado (gap-2). */
export const SECTION_TITLE = "flex items-baseline gap-2 text-label-sm text-foreground"

/** Etiqueta chica sobre un título o al frente de un grupo (menús, avisos): atenuada, sin mayúsculas. */
export const KICKER = "text-body-sm text-muted-foreground"

/** Título de sección con su conteo atenuado al lado: se lee primero el nombre y luego el número. */
export function SectionTitle({ as: Tag = "h2", id, count, className, children }: {
  as?: "h2" | "h3" | "h4" | "p"
  id?: string
  count?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <Tag id={id} className={cn(SECTION_TITLE, className)}>
      {children}
      {count !== undefined && <span className="text-muted-foreground">{count}</span>}
    </Tag>
  )
}
