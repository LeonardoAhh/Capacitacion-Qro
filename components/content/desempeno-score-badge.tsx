import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { UMBRAL_CALIFICACION_APROBATORIA } from "@/lib/types/desempeno"

interface ScoreBadgeProps {
  score: number | null | undefined
  className?: string
}

export function ScoreBadge({ score, className = "" }: ScoreBadgeProps) {
  if (score == null) return null

  const pct = Math.min(100, Math.max(0, score))
  const variant = pct < 60 ? "destructive" : pct < UMBRAL_CALIFICACION_APROBATORIA ? "warning" : "success"

  return (
    <Badge
      variant={variant}
      aria-label={`Calificación final: ${pct} de 100`}
      className={cn("shrink-0 tabular-nums", className)}
    >
      {pct.toFixed(0)}%
    </Badge>
  )
}
