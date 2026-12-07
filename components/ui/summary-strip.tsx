import type { ReactNode } from "react"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

export interface SummaryItem {
  label: string
  value: number
  detail: string
  /** Color del valor (p. ej. "text-success"); por defecto, el del texto. */
  tone?: string
}

/**
 * Resumen en una sola franja: 2 columnas y 4 cuando la card mide 36rem o más (container query). Con `verticalXl`, desde xl una columna
 * compacta (etiqueta y detalle a la izquierda, valor a la derecha). `header` va como primera fila.
 */
export function SummaryStrip({ items, loading = false, verticalXl = false, header }: {
  items: SummaryItem[]; loading?: boolean; verticalXl?: boolean; header?: ReactNode
}) {
  return (
    <Card className="@container overflow-hidden">
      {header && <div className="min-w-0 border-b px-(--card-padding) py-3">{header}</div>}
      <dl className={cn("grid grid-cols-2 @xl:grid-cols-4", verticalXl && "xl:grid-cols-1")}>
        {items.map(({ label, value, detail, tone }, index) => (
          <div key={label} className={cn(
            "min-w-0 space-y-1 p-(--card-padding)", index % 2 === 1 && "border-l", index >= 2 && "border-t @xl:border-t-0", index === 2 && "@xl:border-l",
            verticalXl && "xl:grid xl:grid-cols-[minmax(0,1fr)_auto] xl:gap-x-3 xl:space-y-0 xl:py-3",
            verticalXl && (index === 0 ? "xl:border-l-0" : "xl:border-l-0 xl:border-t"),
          )}>
            <dt className="text-body-sm text-muted-foreground">{label}</dt>
            <dd className={cn("text-heading-xl tabular-nums", verticalXl && "xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:self-center xl:text-heading-lg", tone ?? "text-foreground")}>{loading ? <Skeleton className="h-7 w-12" /> : value}</dd>
            <dd className={cn("truncate text-body-sm text-muted-foreground", verticalXl && "xl:col-start-1")}>{loading ? <Skeleton className="h-4 w-20" /> : detail}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}
