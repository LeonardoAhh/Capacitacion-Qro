"use client"

import { useState } from "react"
import { ArrowUpRight, BadgeAlert, BadgeCheck, Download } from "lucide-react"
import { Spinner } from "@/components/ui/spinner"
import type { AsistenteExportacion, AsistenteGrafica, WidgetsAsistente } from "@/lib/asistente/conocimiento"
import { descargarExportacionAsistente } from "@/lib/asistente/exportar-cliente"
import { nombrePropio } from "@/lib/texto/nombre-propio"

const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-6)",
  "var(--chart-7)",
  "var(--chart-8)",
  "var(--chart-9)",
  "var(--chart-10)",
  "var(--chart-11)",
  "var(--chart-12)",
] as const

function formatearEtiqueta(label: string): string {
  return label === label.toUpperCase() && /[A-ZÁÉÍÓÚÑ]/.test(label)
    ? (nombrePropio(label) ?? label)
    : label
}

function GraficaRespuesta({ chart }: { chart: AsistenteGrafica }) {
  const maxVal = Math.max(
    chart.max ?? 0,
    chart.target ?? 0,
    ...chart.items.map(i => i.value),
    1,
  )
  const sufijo = chart.unit ? (chart.unit === "%" ? "%" : ` ${chart.unit}`) : ""
  const targetPct = chart.target !== undefined ? Math.min(100, Math.max(0, (chart.target / maxVal) * 100)) : null

  return (
    <div className="mt-2.5 rounded-xl border border-border bg-muted/30 p-3">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <p className="text-label-sm text-foreground">{chart.title}</p>
        {chart.target !== undefined && (
          <span className="shrink-0 text-body-sm tabular-nums text-muted-foreground">
            Meta {chart.target}{sufijo}
          </span>
        )}
      </div>
      <div className="space-y-2">
        {chart.items.map((item, idx) => {
          const widthPct = Math.min(100, Math.max(2, (item.value / maxVal) * 100))
          const color = CHART_COLORS[idx % CHART_COLORS.length]
          return (
            <div key={`${item.label}-${idx}`} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-body-sm">
                <span className="truncate text-foreground">{formatearEtiqueta(item.label)}</span>
                <span className="shrink-0 font-medium tabular-nums text-foreground">
                  {item.value}{sufijo}
                </span>
              </div>
              <div className="relative h-2 w-full overflow-hidden rounded-sm bg-muted">
                <div
                  className="h-full rounded-sm transition-all duration-(--motion-base-duration)"
                  style={{ width: `${widthPct}%`, backgroundColor: color }}
                />
                {targetPct !== null && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 w-px bg-foreground/50"
                    style={{ left: `${targetPct}%` }}
                  />
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function BotonExportar({ spec }: { spec: AsistenteExportacion }) {
  const [estado, setEstado] = useState<"idle" | "loading" | "done" | "error">("idle")

  const manejarClick = async () => {
    if (estado === "loading") return
    setEstado("loading")
    try {
      await descargarExportacionAsistente(spec)
      setEstado("done")
      window.setTimeout(() => setEstado("idle"), 2500)
    } catch {
      setEstado("error")
      window.setTimeout(() => setEstado("idle"), 3000)
    }
  }

  return (
    <button
      type="button"
      onClick={() => void manejarClick()}
      disabled={estado === "loading"}
      className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-body-sm font-medium text-foreground transition-colors duration-(--motion-fast-duration) hover:border-input hover:bg-muted disabled:opacity-60"
    >
      {estado === "loading" ? (
        <Spinner className="size-3.5" />
      ) : estado === "done" ? (
        <BadgeCheck className="size-3.5 text-success" aria-hidden="true" />
      ) : estado === "error" ? (
        <BadgeAlert className="size-3.5 text-destructive" aria-hidden="true" />
      ) : (
        <Download className="size-3.5 text-primary-text" aria-hidden="true" />
      )}
      <span>
        {estado === "done"
          ? "Descargado"
          : estado === "error"
            ? "Reintentar descarga"
            : spec.label}
      </span>
    </button>
  )
}

export function AsistenteWidgets({
  widgets,
  onNavigate,
}: {
  widgets?: WidgetsAsistente
  onNavigate: (href: string) => void
}) {
  if (!widgets) return null
  const tieneAcciones = Boolean(widgets.actions && widgets.actions.length > 0)
  const tieneExports = Boolean(widgets.exports && widgets.exports.length > 0)
  if (!widgets.chart && !tieneAcciones && !tieneExports) return null

  return (
    <div className="mt-2 space-y-2">
      {widgets.chart && <GraficaRespuesta chart={widgets.chart} />}

      {(tieneExports || tieneAcciones) && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {widgets.exports?.map(exp => (
            <BotonExportar key={exp.id} spec={exp} />
          ))}
          {widgets.actions?.map(action => (
            <button
              key={action.href}
              type="button"
              onClick={() => onNavigate(action.href)}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1 text-body-sm text-foreground transition-colors duration-(--motion-fast-duration) hover:border-input hover:bg-muted"
            >
              <span>{action.label}</span>
              <ArrowUpRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
