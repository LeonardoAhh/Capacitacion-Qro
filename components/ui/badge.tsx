import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { BadgeAlert, BadgeCheck, Clock3, Info, type LucideIcon } from "lucide-react"

import { cn } from "@/lib/utils"

/**
 * Badges opacos, sin transparencia: fondo de tarjeta, borde neutro y el color del
 * estado solo en texto e ícono. Así no hay tintes pastel y se leen igual sobre
 * tarjeta, fondo o foto. Son etiquetas estáticas: sin hover. Nunca saltan de línea ni
 * se recortan: la columna o el contenedor se dimensiona para la etiqueta más larga.
 * Dentro de una celda de tabla pierden borde, fondo y relleno lateral (globals.css): ícono y texto
 * de color, alineados con la columna; 20 cajitas en una tabla serían ruido.
 * `solid` (solo destructive): el único badge con relleno, para lo que ya se pasó (Vencido). Conserva
 * su relleno también en tablas y sobre fotos.
 */
const badgeVariants = cva(
  "inline-flex items-center whitespace-nowrap rounded-md border border-border bg-card [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "text-primary-text",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        destructive: "text-destructive",
        outline: "text-foreground",
        success: "text-success",
        warning: "text-warning-deep",
        info: "text-info",
      },
      solid: {
        true: "border-destructive bg-destructive text-destructive-foreground",
      },
      size: {
        default: "gap-1.5 px-2.5 py-0.5 text-body-sm [&_svg]:size-3.5",
        sm: "gap-1 px-2 py-0.5 text-body-sm [&_svg]:size-3",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

/** Todo badge de estado lleva ícono: el estado no depende solo del color. */
const STATE_ICON: Partial<Record<NonNullable<BadgeProps["variant"]>, LucideIcon>> = {
  destructive: BadgeAlert,
  warning: Clock3,
  success: BadgeCheck,
  info: Info,
}

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  /** Ícono propio; los badges de estado usan uno por defecto. Los de datos solo lo llevan si aporta. */
  icon?: LucideIcon
}

function Badge({ className, variant, size, solid, icon, children, ...props }: BadgeProps) {
  const Icon = icon ?? (variant ? STATE_ICON[variant] : undefined)
  return (
    <span data-slot="badge" data-solid={solid || undefined} className={cn(badgeVariants({ variant, size, solid }), className)} {...props}>
      {Icon && <Icon aria-hidden="true" />}
      {children}
    </span>
  )
}

export { Badge, badgeVariants }
