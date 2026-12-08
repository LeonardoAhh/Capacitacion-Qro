import * as React from "react"
import { Spinner } from "@/components/ui/spinner"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

// Tamaños visuales menores a 44px añaden `touch-target` (globals.css) para
// conservar el área táctil mínima sin padding vertical (AGENTS.md §3.3, §6).
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-[color,background-color,border-color,box-shadow,transform] duration-(--motion-fast-duration) disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        // Sólidos con canto de tecla (ui-raised); claros con el canto apenas marcado (ui-raised-soft).
        default: "bg-primary text-primary-foreground ui-hover-primary ui-raised",
        destructive:
          "bg-destructive text-destructive-foreground ui-hover-destructive ui-raised",
        outline:
          "border border-border bg-card ui-raised-soft hover:border-input hover:bg-accent hover:text-accent-foreground",
        secondary:
          "bg-secondary text-secondary-foreground ui-hover-secondary ui-raised-soft",
        ghost: "hover:bg-accent hover:text-accent-foreground active:bg-secondary",
        link: "text-primary-text underline-offset-4 hover:underline",
      },
      shape: {
        pill: "rounded-marketing",
        square: "rounded-md",
      },
      size: {
        default: "h-(--control-height) px-4 text-body-md",
        xs: "relative touch-target h-7 rounded-md px-2 text-body-sm",
        sm: "relative touch-target h-(--control-height-sm) rounded-md px-3 text-body-md",
        lg: "h-(--control-height) rounded-md px-8 text-body-md",
        icon: "relative touch-target size-(--control-height)",
        /** Ícono compacto (36px, 32 en compacto) con área táctil de 44px: barras densas como el header. */
        "icon-sm": "relative touch-target size-(--control-height-sm)",
        marketing: "h-11 px-3.5 text-body-md",
        nav: "relative touch-target h-9 px-1.5 text-body-md",
      },
    },
    defaultVariants: {
      variant: "default",
      shape: "square",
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
  ({ className, variant, shape, size, asChild = false, loading = false, children, ...props }, ref) => {
    const classes = cn(buttonVariants({ variant, shape, size, className }))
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
