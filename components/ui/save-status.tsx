import { BadgeCheck, BadgeAlert, LoaderCircle } from "lucide-react"
import type { AutosaveStatus } from "@/lib/hooks/useAutosave"
import { cn } from "@/lib/utils"

/**
 * Estado del autoguardado junto al título: "Guardando…", "Guardado" o el error.
 * Sin notificación por cada guardado; el texto se anuncia con `role="status"`.
 */
export function SaveStatus({ status, error = "No se guardó", className }: {
  status: AutosaveStatus
  /** Texto del error (p. ej. "Falta el nombre"). */
  error?: string
  className?: string
}) {
  const content = status === "pending" || status === "saving"
    ? { Icon: LoaderCircle, label: "Guardando…", tone: "text-muted-foreground", spin: true }
    : status === "saved"
      ? { Icon: BadgeCheck, label: "Guardado", tone: "text-success", spin: false }
      : status === "error"
        ? { Icon: BadgeAlert, label: error, tone: "text-destructive", spin: false }
        : null

  return (
    <span role="status" className={cn("inline-flex min-h-5 items-center gap-1 whitespace-nowrap text-body-sm", content?.tone, className)}>
      {content && (
        <>
          <content.Icon aria-hidden="true" className={cn("size-3.5 shrink-0", content.spin && "animate-spin motion-reduce:animate-none")} />
          {content.label}
        </>
      )}
    </span>
  )
}
