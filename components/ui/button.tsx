import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { Loader2 } from "lucide-react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

// Tamaños visuales menores a 44px añaden `touch-target` (globals.css) para
// conservar el área táctil mínima sin padding vertical (AGENTS.md §3.3, §6).
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground ui-hover-primary",
        destructive:
          "bg-destructive text-destructive-foreground ui-hover-destructive",
        outline:
          "border border-border bg-card hover:bg-accent hover:text-accent-foreground",
        secondary:
          "bg-secondary text-secondary-foreground ui-hover-secondary",
        ghost: "hover:bg-accent hover:text-accent-foreground",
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
        lg: "h-(--control-height) rounded-md px-8 text-body-lg",
        icon: "relative touch-target size-(--control-height)",
        marketing: "h-11 px-[14px] text-body-lg",
        nav: "relative touch-target h-9 px-[6px] text-body-md",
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
        {loading && <Loader2 data-spinner className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
        {children}
      </button>
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
