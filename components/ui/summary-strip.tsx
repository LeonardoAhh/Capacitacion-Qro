"use client"

import type { ReactNode } from "react"
import { ArrowDown, ArrowUp } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { useResalteCambio } from "@/components/ui/resalte-cambio"

export interface SummaryItem {
  label: string
  value: number
  detail: string
  /** Color del valor (p. ej. "text-success"); por defecto, el del texto. */
  tone?: string
  /**
   * Cambio contra el periodo anterior, junto al valor: `texto` ya con unidad ("3", "0.4 pts"),
   * `sube` la dirección y `favorable` si eso es bueno (verde) o no (ámbar). `contra` completa la
   * lectura en voz ("el mes anterior"). Sin cambio, no se pasa.
   */
  cambio?: { texto: string; sube: boolean; favorable: boolean; contra: string }
}

/**
 * Resumen en una sola franja: 2 columnas (la última de un número impar ocupa el renglón) y 4 cuando
 * la card mide 36rem o más (container query); tres datos, siempre en un renglón. Con `verticalXl`, desde xl una columna
 * compacta (etiqueta y detalle a la izquierda, valor a la derecha). `header` va como primera fila.
 */
export function SummaryStrip({ items, loading = false, verticalXl = false, header }: {
  items: SummaryItem[]; loading?: boolean; verticalXl?: boolean; header?: ReactNode
}) {
  // Tres datos van siempre en un renglón: en 2 columnas el tercero dejaba un hueco.
  const tres = items.length === 3
  return (
    <Card className="@container overflow-hidden">
      {header && <div className="min-w-0 border-b px-(--card-padding) py-3">{header}</div>}
      <dl className={cn("grid", tres ? "grid-cols-3" : "grid-cols-2 @xl:grid-cols-4", verticalXl && "xl:grid-cols-1")}>
        {items.map(({ label, value, detail, tone, cambio }, index) => (
          <SummaryCell key={label} resalte={loading ? undefined : `${value}|${detail}`} className={cn(
            "min-w-0 space-y-1 p-(--card-padding)",
            tres ? index > 0 && "border-l"
              : cn(index % 2 === 1 && "border-l", index >= 2 && "border-t @xl:border-t-0", index === 2 && "@xl:border-l"),
            // Con otro número impar, la última ocupa su renglón completo en 2 columnas: sin hueco a la derecha.
            !tres && items.length % 2 === 1 && index === items.length - 1 && "col-span-2 @xl:col-span-1",
            verticalXl && "xl:col-span-1 xl:grid xl:grid-cols-[minmax(0,1fr)_auto] xl:gap-x-3 xl:space-y-0 xl:py-3",
            verticalXl && (index === 0 ? "xl:border-l-0" : "xl:border-l-0 xl:border-t"),
          )}>
            <dt className="text-body-sm text-muted-foreground">{label}</dt>
            <dd className={cn("text-heading-xl tabular-nums", verticalXl && "xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:self-center xl:text-heading-lg", tone ?? "text-foreground")}>{loading ? <Skeleton className="h-7 w-12" /> : (
              <span className="flex items-baseline gap-x-2">
                {value}
                {cambio && <Cambio {...cambio} />}
              </span>
            )}</dd>
            {/* Con tres en un renglón angosto, el detalle solo cabe desde 36rem de card. */}
            <dd className={cn("truncate text-body-sm text-muted-foreground", tres && "hidden @xl:block", verticalXl && "xl:col-start-1")}>{loading ? <Skeleton className="h-4 w-20" /> : detail}</dd>
          </SummaryCell>
        ))}
      </dl>
    </Card>
  )
}

/** Celda de la franja: si su valor cambia ya mostrado (datos nuevos en segundo plano), se resalta un momento. */
function SummaryCell({ resalte, className, children }: { resalte: string | undefined; className: string; children: ReactNode }) {
  return <div className={cn(className, useResalteCambio(resalte))}>{children}</div>
}

function Cambio({ texto, sube, favorable, contra }: NonNullable<SummaryItem["cambio"]>) {
  const Flecha = sube ? ArrowUp : ArrowDown
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-label-sm", favorable ? "text-success" : "text-warning-deep")}>
      <Flecha aria-hidden="true" className="size-3.5" />
      {texto}
      <span className="sr-only">{sube ? " más" : " menos"} que {contra}</span>
    </span>
  )
}
