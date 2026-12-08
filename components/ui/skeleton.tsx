import { cn } from "@/lib/utils"

/**
 * Lugar de algo que carga. El tinte es relativo (texto al 7%), así se ve igual sobre tarjeta y
 * sobre la bandeja de main; el brillo lo recorre de izquierda a derecha (extrusión, globals.css).
 */
function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("ui-skeleton rounded-md bg-foreground/7", className)}
      {...props}
    />
  )
}

export { Skeleton }
