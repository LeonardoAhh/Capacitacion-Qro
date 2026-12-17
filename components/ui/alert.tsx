import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { BadgeAlert } from "lucide-react"

import { cn } from "@/lib/utils"

/** Alertas opacas: fondo de tarjeta; el estado va en borde, texto e ícono, nunca en un tinte translúcido. */
const alertVariants = cva(
  "relative w-full rounded-xl border bg-(--card-surface) p-4 [&>svg~*]:pl-7 [&>svg]:absolute [&>svg]:left-4 [&>svg]:top-4.5 [&>svg]:text-foreground",
  {
    variants: {
      variant: {
        default: "text-foreground",
        destructive:
          "border-destructive text-destructive [&>svg]:text-destructive",
        warning: "border-warning-deep text-foreground [&>svg]:text-warning-deep",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

const Alert = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & VariantProps<typeof alertVariants>
>(({ className, variant, ...props }, ref) => (
  <div
    ref={ref}
    role="alert"
    className={cn(alertVariants({ variant }), className)}
    {...props}
  />
))
Alert.displayName = "Alert"

const AlertTitle = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <p
    ref={ref}
    className={cn("mb-1 text-label-sm", className)}
    {...props}
  />
))
AlertTitle.displayName = "AlertTitle"

const AlertDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("text-body-md", className)}
    {...props}
  />
))
AlertDescription.displayName = "AlertDescription"

/** Error en línea de guardado o carga (no ligado a un campo): tamaño único, ícono BadgeAlert y role="alert". */
function InlineError({ className, children, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  if (!children) return null
  return (
    <p
      role="alert"
      className={cn("flex items-start gap-1.5 text-body-sm text-destructive", className)}
      {...props}
    >
      <BadgeAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  )
}

export { Alert, AlertTitle, AlertDescription, InlineError }
