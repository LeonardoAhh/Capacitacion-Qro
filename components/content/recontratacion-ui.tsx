import {
  CalendarClock,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  ShieldQuestion,
  type LucideIcon,
} from "lucide-react"
import { Badge, type BadgeProps } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { daysFromToday, formatDate, type NuevoIngreso } from "@/lib/hooks"
import {
  URGENCY_THRESHOLDS,
  type Recomendacion,
  type UrgencyLevel,
} from "@/components/content/recontratacion-logic"

export const RECO_META: Record<
  Recomendacion,
  { label: string; icon: LucideIcon; variant: NonNullable<BadgeProps["variant"]> }
> = {
  viable: {
    label: "Viable",
    icon: CheckCircle2,
    variant: "success",
  },
  revisar: {
    label: "Revisar",
    icon: AlertTriangle,
    variant: "warning",
  },
  "no-viable": {
    label: "No recomendado",
    icon: AlertCircle,
    variant: "destructive",
  },
  "sin-datos": {
    label: "Sin datos",
    icon: ShieldQuestion,
    variant: "secondary",
  },
}

const URGENCY_TEXT: Record<UrgencyLevel, string> = {
  expired: "text-destructive",
  critical: "text-destructive",
  warning: "text-foreground",
  normal: "text-muted-foreground",
  indefinite: "text-muted-foreground",
}

export function Dato({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-body-sm text-muted-foreground">{label}</dt>
      <dd className="break-words text-label-sm text-foreground">{value}</dd>
    </div>
  )
}

export function StatusBadge({
  urgency,
  record,
}: {
  urgency: UrgencyLevel
  record: NuevoIngreso
}) {
  const diff = daysFromToday(record.termino_contrato)

  if (urgency === "indefinite") {
    return (
      <span className="inline-flex items-center gap-2 text-body-md text-muted-foreground">
        <CalendarClock className="size-4 shrink-0" aria-hidden="true" />
        Indeterminado
      </span>
    )
  }

  const label =
    urgency === "expired"
      ? `Venció ${formatDate(record.termino_contrato)}`
      : record.termino_contrato
        ? `Término ${formatDate(record.termino_contrato)}`
        : "Sin término"

  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2 text-body-md", URGENCY_TEXT[urgency])}>
      <CalendarClock
        className={cn(
          "size-4 shrink-0",
          urgency === "warning" && "text-warning-deep",
          urgency === "critical" && "text-destructive",
        )}
        aria-hidden="true"
      />
      <span className="truncate tabular-nums">{label}</span>
      {diff != null && diff >= 0 && diff <= URGENCY_THRESHOLDS.warning && (
        <Badge variant={urgency === "critical" ? "destructive" : "warning"} size="sm" className="shrink-0 tabular-nums">
          {diff === 0 ? "hoy" : `${diff}d`}
        </Badge>
      )}
    </span>
  )
}
