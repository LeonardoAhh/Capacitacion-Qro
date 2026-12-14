"use client"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { SECTION_TITLE } from "@/components/ui/section-title"

/** Muestra en vivo cómo quedan la paleta, el acento, el contraste y la tipografía activos. */
export function AppearancePreview({ summary }: { summary: string }) {
  return (
    <Card asChild className="p-(--card-padding)">
      <section className="space-y-3" aria-label="Vista previa de apariencia">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className={SECTION_TITLE}>Vista previa</h3>
          <span className="text-body-sm text-muted-foreground">{summary}</span>
        </div>
        <div
          aria-hidden="true"
          className="dot-grid pointer-events-none select-none rounded-md border border-border bg-background p-3"
        >
          <div className="space-y-3 rounded-md border border-border bg-card p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-label-sm text-foreground">Evaluación de desempeño</p>
                <p className="truncate text-body-sm text-muted-foreground">Operador de Producción A · 2026</p>
              </div>
              <div className="flex items-center gap-1.5">
                <Badge variant="success" size="sm">Aprobada</Badge>
                <Badge variant="default" size="sm">Activa</Badge>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                readOnly
                tabIndex={-1}
                value="Cumplir al 100% con el plan semanal"
                className="min-w-40 flex-1 md:h-(--control-height-sm)"
              />
              <Button type="button" variant="outline" size="sm" tabIndex={-1}>Cancelar</Button>
              <Button type="button" size="sm" tabIndex={-1}>Guardar</Button>
            </div>
          </div>
        </div>
      </section>
    </Card>
  )
}
