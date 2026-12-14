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

/**
 * Renglones de una lista o tabla que carga; `label` dice qué se está cargando. Cada renglón mide lo
 * que una fila de tabla (--table-row-height) y se separan por 1px, como las filas: al cargar no brinca.
 */
function SkeletonList({ label, rows = 6, className }: { label: string; rows?: number; className?: string }) {
  return (
    <div role="status" aria-label={label} className={cn("space-y-px", className)}>
      {Array.from({ length: rows }, (_, index) => <Skeleton key={index} className="h-(--table-row-height) w-full" />)}
    </div>
  )
}

export { Skeleton, SkeletonList }
