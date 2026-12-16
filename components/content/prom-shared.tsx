"use client"

import { BadgeCheck, BadgeAlert } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import type { BadgeProps } from "@/components/ui/badge"
import type { AptitudStatus } from "@/lib/promociones/types"
import { APTITUD_LABEL } from "@/lib/promociones/table-config"
import { PROMOTION_ICON } from "@/lib/promociones/icon-styles"

const aptitudVariant: Record<AptitudStatus, NonNullable<BadgeProps["variant"]>> = {
  apto: "success",
  no_apto: "destructive",
  pendiente: "secondary",
  pendiente_examen: "warning",
  examen_aplicado: "warning",
  en_revision: "info",
  bloqueado_examen: "destructive",
}

/** `hasta`: fecha en que puede volver a presentar, solo para Penalizado. */
export function AptitudBadge({ status, hasta }: { status: AptitudStatus; hasta?: Date | null }) {
  const label = status === "bloqueado_examen" && hasta
    ? `${APTITUD_LABEL.bloqueado_examen} hasta ${hasta.toLocaleDateString("es-MX", { day: "2-digit", month: "short" })}`
    : APTITUD_LABEL[status]
  return (
    <Badge variant={aptitudVariant[status]} size="sm">{label}</Badge>
  )
}

export function CriterioRow({
  label,
  cumple,
  valor,
  minimo,
  unidad = "",
}: {
  label: string
  cumple: boolean
  valor: string | number
  minimo: string | number
  unidad?: string
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5">
      <div className="flex min-w-0 items-center gap-2 text-body-md text-foreground">
        {cumple ? (
          <BadgeCheck aria-hidden="true" className={`${PROMOTION_ICON.control} shrink-0 text-success`} />
        ) : (
          <BadgeAlert aria-hidden="true" className={`${PROMOTION_ICON.control} shrink-0 text-destructive`} />
        )}
        <span className="min-w-0 break-words">
          <span className="sr-only">{cumple ? "Cumple: " : "No cumple: "}</span>
          {label}
        </span>
      </div>
      <div className="shrink-0 text-right">
        <span className={`text-label-sm ${cumple ? "text-success" : "text-destructive"}`}>
          {valor}{unidad}
        </span>
        <span className="ml-1.5 text-body-sm text-muted-foreground">/ mín {minimo}{unidad}</span>
      </div>
    </div>
  )
}
