import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * Lugar sin registros: una ranura vacía de borde punteado (el mismo lenguaje que "Agregar filtro").
 * - Con `title`: ícono, título en label-sm y descripción en body-sm muted.
 * - Sin título: solo el texto (`description` o `children`) en body-md muted.
 * - `size="sm"`: una sola línea, para indicadores sin registros en el periodo.
 */
export function EmptyState({ icon, title, description, children, action, size = "md", className }: {
  /** Ícono ya dibujado (lucide con size-6 text-muted-foreground, o el tono del estado). */
  icon?: ReactNode
  title?: ReactNode
  description?: ReactNode
  /** Igual que `description`; cómodo para un texto suelto. */
  children?: ReactNode
  action?: ReactNode
  size?: "md" | "sm"
  className?: string
}) {
  const texto = description ?? children

  if (size === "sm") {
    return (
      <div className={cn("flex items-center gap-2 rounded-xl border border-dashed px-(--card-padding) py-4 [&_svg]:size-4", className)}>
        {icon}
        <p className="min-w-0 text-body-md text-foreground">
          {title}
          {texto && <span className="text-muted-foreground"> {texto}</span>}
        </p>
      </div>
    )
  }

  return (
    <div className={cn("flex flex-col items-center gap-2 rounded-xl border border-dashed px-(--card-padding) py-12 text-center", className)}>
      {icon}
      {title && <p className="text-label-sm text-foreground">{title}</p>}
      {texto && <p className={title ? "text-body-sm text-muted-foreground" : "text-body-md text-muted-foreground"}>{texto}</p>}
      {action}
    </div>
  )
}
