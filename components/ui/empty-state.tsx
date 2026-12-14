import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import { IlustracionPlanta, type Ilustracion } from "@/components/ui/ilustraciones"

/**
 * Lugar sin registros. En md lo delimitan marcas de registro en las esquinas (.marcas-registro, firma
 * Planta); en sm, la ranura de borde punteado de una línea (el mismo lenguaje que "Agregar filtro").
 * - Con `title`: ícono, título en label-sm y descripción en body-sm muted.
 * - Sin título: solo el texto (`description` o `children`) en body-md muted.
 * - `size="sm"`: una sola línea, para indicadores sin registros en el periodo.
 * - `ilustracion` (solo md): dibujo de línea de la planta en lugar del ícono (components/ui/ilustraciones).
 */
export function EmptyState({ icon, ilustracion, title, description, children, action, size = "md", className }: {
  /** Ícono ya dibujado (lucide con size-6 text-muted-foreground, o el tono del estado). */
  icon?: ReactNode
  /** Dibujo de la planta (camión, credencial, carpeta, casco, calendario, libro); reemplaza a `icon`. */
  ilustracion?: Ilustracion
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
    <div className={cn("marcas-registro flex flex-col items-center gap-2 px-(--card-padding) py-12 text-center", className)}>
      {ilustracion ? <IlustracionPlanta nombre={ilustracion} className="mb-1" /> : icon}
      {title && <p className="text-label-sm text-foreground">{title}</p>}
      {texto && <p className={title ? "text-body-sm text-muted-foreground" : "text-body-md text-muted-foreground"}>{texto}</p>}
      {action}
    </div>
  )
}
