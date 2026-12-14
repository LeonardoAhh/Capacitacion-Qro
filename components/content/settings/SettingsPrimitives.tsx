import type { ReactNode } from "react"
import { Card } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { SECTION_TITLE } from "@/components/ui/section-title"

/** Grupo de ajustes sobre tarjeta elevada: rótulo pequeño opcional y filas separadas por una línea. */
export function SettingsGroup({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <Card asChild className="p-(--card-padding)">
      <section className="space-y-1">
        {title && <h3 className={`${SECTION_TITLE} pb-1`}>{title}</h3>}
        <div className="divide-y">{children}</div>
      </section>
    </Card>
  )
}

/** Fila de ajuste: qué es a la izquierda y su control a la derecha (apilado en móvil). */
export function SettingsRow({ label, description, htmlFor, children }: {
  label: string
  description?: string
  htmlFor?: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-2 py-3 first:pt-1 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="min-w-0 flex-1">
        {htmlFor
          ? <Label htmlFor={htmlFor} className="cursor-pointer text-label-sm text-foreground">{label}</Label>
          : <p className="text-label-sm text-foreground">{label}</p>}
        {description && <p className="text-body-sm text-muted-foreground">{description}</p>}
      </div>
      <div className="flex shrink-0 items-center sm:justify-end">{children}</div>
    </div>
  )
}
