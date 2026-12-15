import * as React from "react"
import { Spinner } from "@/components/ui/spinner"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

// Tamaños visuales menores a 44px añaden `touch-target` (globals.css) para
// conservar el área táctil mínima sin padding vertical (AGENTS.md §3.3, §6).
// ui-press-morph (globals.css): al presionar, la esquina se cierra con el resorte rápido de M3 Expressive.
const buttonVariants = cva(
  "ui-press-morph inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        // Sólidos con canto de tecla (ui-raised); claros con el canto apenas marcado (ui-raised-soft).
        default: "bg-primary text-primary-foreground ui-hover-primary ui-raised",
        destructive:
          "bg-destructive text-destructive-foreground ui-hover-destructive ui-raised",
        outline:
          "border border-border bg-card ui-raised-soft hover:border-input hover:bg-row-hover hover:text-foreground",
        // Tonal de M3 Expressive: el primario apenas tintado, para la acción que sigue a la principal.
        secondary:
          "bg-primary-container text-primary-text hover:bg-primary-container-hover",
        ghost: "hover:bg-row-hover hover:text-foreground active:bg-secondary",
        link: "text-primary-text underline-offset-4 hover:underline",
      },
      size: {
        default: "h-(--control-height) px-4 text-body-md",
        xs: "relative touch-target h-7 rounded-md px-2 text-body-sm",
        sm: "relative touch-target h-(--control-height-sm) rounded-md px-3 text-body-md",
        lg: "h-(--control-height) rounded-md px-8 text-body-md",
        icon: "relative touch-target size-(--control-height)",
        /** Ícono compacto (36px, 32 en compacto) con área táctil de 44px: barras densas como el header. */
        "icon-sm": "relative touch-target size-(--control-height-sm)",
        // Ícono cuadrado en pantallas chicas; desde lg, ícono + texto. El <span> del texto queda como
        // nombre accesible (sr-only) mientras no se ve, así no hace falta aria-label.
        "icon-sm-label": "relative touch-target h-(--control-height-sm) w-(--control-height-sm) text-body-md max-lg:[&>span]:sr-only lg:w-auto lg:px-3",
      },
      // Borrar o quitar: rojo con texto; con solo ícono, gris que se vuelve rojo al pasar (design.md).
      destructive: {
        true: "text-destructive hover:text-destructive",
      },
    },
    compoundVariants: [
      // Los botones de solo ícono transparentes van en gris y toman el texto al pasar el mouse.
      { variant: "ghost", size: ["icon", "icon-sm", "icon-sm-label"], className: "text-muted-foreground" },
      { destructive: true, size: ["icon", "icon-sm"], className: "text-muted-foreground hover:text-destructive" },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
  /**
   * Trabajando: conserva su texto, cambia su ícono por uno que gira y no se puede volver a
   * presionar. No aplica con `asChild`.
   */
  loading?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, destructive, asChild = false, loading = false, children, ...props }, ref) => {
    const classes = cn(buttonVariants({ variant, size, destructive, className }))
    if (asChild) return <Slot className={classes} ref={ref} {...props}>{children}</Slot>
    return (
      <button
        className={cn(classes, loading && "[&>svg:not([data-spinner])]:hidden")}
        ref={ref}
        {...props}
        disabled={props.disabled || loading}
        aria-busy={loading || props["aria-busy"] || undefined}
      >
        {loading && <Spinner />}
        {children}
      </button>
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
