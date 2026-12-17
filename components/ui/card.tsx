import * as React from "react"
import { Slot } from "@radix-ui/react-slot"

import { cn } from "@/lib/utils"

/**
 * Superficie de contenido. `asChild` viste otro elemento (article, section, ol…) con el mismo
 * borde, fondo, radio y sombra, sin perder su semántica. `interactive` (o un `onClick`) la eleva
 * un poco al pasar el mouse; en el workspace entra en cascada con la página (`data-slot`).
 */
const Card = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & { asChild?: boolean; interactive?: boolean }
>(({ className, asChild, interactive, ...props }, ref) => {
  const Comp = asChild ? Slot : "div"
  return (
    <Comp
      ref={ref}
      data-slot="card"
      className={cn(
        // En claro: superficie --background plana con hairline sobre bandeja clara; en oscuro conserva --card y sombra.
        "rounded-xl border bg-(--card-surface) text-card-foreground shadow-(--card-surface-shadow)",
        (interactive ?? Boolean(props.onClick)) &&
          "transition-[box-shadow,transform,border-color] duration-(--motion-fast-duration) hover:-translate-y-px hover:shadow-(--floating-shadow-hover)",
        className
      )}
      {...props}
    />
  )
})
Card.displayName = "Card"

/**
 * Encabezado de tarjeta. Por defecto: título y descripción con el relleno de la tarjeta y 12px abajo,
 * antes de CardContent. `divided`: franja con línea inferior (filtros, avance, título con acción) a la
 * misma altura en todas las tarjetas; la disposición de adentro la pone quien la usa.
 */
const CardHeader = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & { divided?: boolean }
>(({ className, divided, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(divided ? "border-b px-(--card-padding) py-3" : "flex flex-col space-y-1.5 p-(--card-padding) pb-3", className)}
    {...props}
  />
))
CardHeader.displayName = "CardHeader"

const CardContent = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("p-(--card-padding) pt-0", className)} {...props} />
))
CardContent.displayName = "CardContent"

export { Card, CardHeader, CardContent }
