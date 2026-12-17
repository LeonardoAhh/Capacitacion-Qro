"use client"

import { useId } from "react"
import { LockKeyhole, Wrench } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Pista } from "@/components/ui/tooltip"
import type { MaintenanceVariant } from "@/lib/hooks/useMaintenanceMode"

const COPY = {
  label: "Mantenimiento activo: ver estado del entorno local",
  title: "Mantenimiento activo",
  description: "Puedes seguir trabajando en este entorno local.",
  local: "Local",
  localStatus: "Acceso permitido",
  production: "Producción",
  productionStatus: "Acceso bloqueado",
} as const

export function MaintenanceLocalIndicator({ variant = "maintenance" }: { variant?: MaintenanceVariant }) {
  const titleId = useId()
  const descriptionId = useId()
  const title = variant === "outage" ? "Servicio no disponible (503)" : COPY.title

  return (
    <div className="fixed bottom-24 right-(--notice-edge) z-(--z-flotante) mb-[env(safe-area-inset-bottom)] md:bottom-(--notice-edge) print:hidden">
      <Popover>
        <PopoverTrigger asChild>
          <Pista texto={title}><Button
            type="button"
            variant="outline"
            size="icon-sm"
            className="relative ui-floating-surface rounded-md text-warning-deep hover:text-warning-deep"
            aria-label={COPY.label}
          >
            <Wrench aria-hidden="true" />
          </Button></Pista>
        </PopoverTrigger>
        <PopoverContent
          side="top"
          align="end"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          className="w-80 p-0"
        >
          <div className="flex items-start gap-3 p-4">
            <span className="grid size-9 shrink-0 place-items-center rounded-md border border-border bg-card text-warning-deep">
              <Wrench className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 space-y-0.5">
              <h2 id={titleId} className="text-label-sm text-foreground">{title}</h2>
              <p id={descriptionId} className="text-body-sm text-muted-foreground">{COPY.description}</p>
            </div>
          </div>
          <dl className="divide-y divide-border border-t border-border text-body-sm">
            <div className="flex items-center justify-between gap-3 px-4 py-2.5">
              <dt className="text-muted-foreground">{COPY.local}</dt>
              <dd>
                <Badge variant="success" size="sm">{COPY.localStatus}</Badge>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-2.5">
              <dt className="text-muted-foreground">{COPY.production}</dt>
              <dd>
                <Badge variant="destructive" size="sm" icon={LockKeyhole}>{COPY.productionStatus}</Badge>
              </dd>
            </div>
          </dl>
        </PopoverContent>
      </Popover>
    </div>
  )
}
