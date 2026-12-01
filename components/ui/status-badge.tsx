import { STATUS_META } from "@/lib/constants/status"
import type { CourseMatch } from "@/lib/hooks"
import { Badge } from "@/components/ui/badge"
import type { BadgeProps } from "@/components/ui/badge"

const STATUS_TO_VARIANT: Record<CourseMatch['status'], NonNullable<BadgeProps['variant']>> = {
  exact: "success",
  alias: "info",
  approximate: "warning",
  unknown: "destructive",
}

export function StatusBadge({ status }: { status: CourseMatch['status'] }) {
  const meta = STATUS_META[status]
  const variant = STATUS_TO_VARIANT[status]
  return (
    <Badge variant={variant} size="sm" icon={meta.Icon}>{meta.label}</Badge>
  )
}
