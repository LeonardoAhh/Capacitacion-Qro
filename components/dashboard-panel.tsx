"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { BadgeAlert, ChevronLeft, ChevronRight, Maximize2, Minimize2, RotateCw } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardHeader } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { ALL_DEPARTMENTS } from "@/lib/constants/filters"
import { cn } from "@/lib/utils"
import { Pista } from "@/components/ui/tooltip"
import { Skeleton } from "@/components/ui/skeleton"

export const CHART_TOOLTIP_CLASS =
  "min-w-48 ui-floating-surface bg-popover p-3 text-body-sm tabular-nums text-popover-foreground"

/** Puntos de las gráficas de líneas: rellenos; huecos en series secundarias (punteadas). */
export const chartDot = (color: string, outline = false) => outline
  ? { r: 4, fill: "hsl(var(--card))", stroke: color, strokeWidth: 2 }
  : { r: 4, fill: color, strokeWidth: 0 }

export const chartActiveDot = (color: string) => ({ r: 6, fill: color, strokeWidth: 2, stroke: "hsl(var(--card))" })

interface ChartPointProps { cx?: number; cy?: number; index?: number; payload?: unknown }

/** Punto con color propio por dato (p. ej. cumple / bajo meta); `active` es el del cursor. */
export function chartPointDot<T>(colorOf: (payload: T) => string, active = false) {
  return function ChartPoint({ cx, cy, index, payload }: ChartPointProps) {
    if (cx == null || cy == null || payload == null) return <g key={`point-${index}`} />
    const color = colorOf(payload as T)
    return active
      ? <circle key={`point-${index}`} cx={cx} cy={cy} r={6} fill={color} stroke="hsl(var(--card))" strokeWidth={2} />
      : <circle key={`point-${index}`} cx={cx} cy={cy} r={4} fill={color} />
  }
}

/** Guía vertical del tooltip en gráficas de líneas. */
export const CHART_LINE_CURSOR = { stroke: "hsl(var(--border))" }

export interface PanelStat {
  /** Color de la serie en la gráfica (cuadro de la leyenda); sin él, la cifra va sola. */
  color?: string
  label: string
  value: ReactNode
}

/** Cifras clave, con el color de su serie cuando acompañan una gráfica. */
export function PanelStats({ items }: { items: PanelStat[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1">
      {items.map(({ color, label, value }) => (
        <li key={label} className="flex items-center gap-1.5 text-body-sm text-muted-foreground">
          {color && <span className="size-2 shrink-0 rounded-sm" style={{ background: color }} aria-hidden="true" />}
          {label}
          <span className="text-label-sm tabular-nums text-foreground">{value}</span>
        </li>
      ))}
    </ul>
  )
}

/**
 * Encabezado de un panel de Inicio. Sin título: lo da la barra lateral interna.
 * A la izquierda la descripción, las cifras y controles propios (p. ej. pestañas);
 * a la derecha las acciones o filtros.
 */
export function PanelHeader({ description, stats, actions, children }: {
  description?: ReactNode
  stats?: PanelStat[]
  actions?: ReactNode
  children?: ReactNode
}) {
  // Sin descripción ni cifras, controles y acciones quedan en una sola línea centrada.
  const singleLine = !description && !stats?.length
  return (
    <CardHeader className={cn("flex flex-col gap-3 space-y-0 p-(--card-padding) pb-3 sm:flex-row sm:justify-between", singleLine ? "sm:items-center" : "sm:items-start")}>
      <div className="min-w-0 flex-1 space-y-2">
        {description && <p className="text-body-sm text-muted-foreground">{description}</p>}
        {stats && stats.length > 0 && <PanelStats items={stats} />}
        {children}
      </div>
      {actions && <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">{actions}</div>}
    </CardHeader>
  )
}

/**
 * Navegación ‹ valor › para los encabezados de panel (semana, departamento).
 * Sin `onPrevious` / `onNext`, la flecha correspondiente queda deshabilitada.
 */
export function PanelPager({ label, children, previousLabel, nextLabel, onPrevious, onNext, className, inline = false }: {
  /** Nombre accesible de la navegación (p. ej. "Departamento"). */
  label: string
  children: ReactNode
  previousLabel: string
  nextLabel: string
  onPrevious?: () => void
  onNext?: () => void
  className?: string
  /** Mantiene las flechas y el valor agrupados junto a otros controles. */
  inline?: boolean
}) {
  return (
    <nav aria-label={label} className={cn("flex items-center gap-1", inline ? "w-auto" : "w-full justify-between sm:w-auto")}>
      <Button type="button" variant="ghost" size="icon" className="shrink-0" aria-label={previousLabel} disabled={!onPrevious} onClick={onPrevious}>
        <ChevronLeft aria-hidden="true" />
      </Button>
      <span aria-live="polite" className={cn("truncate text-center text-label-sm tabular-nums text-foreground", className)}>{children}</span>
      <Button type="button" variant="ghost" size="icon" className="shrink-0" aria-label={nextLabel} disabled={!onNext} onClick={onNext}>
        <ChevronRight aria-hidden="true" />
      </Button>
    </nav>
  )
}

/**
 * Recorre los departamentos con ‹ ›. La primera opción es "Departamentos" (sin filtro),
 * como el resto de filtros de la app; `getValue` decide si el valor es el id o el nombre.
 */
export function DepartmentPager<T extends { id: string; name: string }>({ departments, value, onChange, getValue }: {
  departments: T[]
  value: string
  onChange: (value: string) => void
  getValue?: (department: T) => string
}) {
  const options = [
    { value: ALL_DEPARTMENTS, name: "Departamentos" },
    ...departments.map(department => ({ value: getValue ? getValue(department) : department.id, name: nombrePropio(department.name) })),
  ]
  const index = Math.max(0, options.findIndex(option => option.value === value))
  const previous = options[index - 1]
  const next = options[index + 1]
  return (
    <PanelPager
      label="Departamento"
      previousLabel={previous ? `Anterior: ${previous.name}` : "Sin departamento anterior"}
      nextLabel={next ? `Siguiente: ${next.name}` : "Sin departamento siguiente"}
      onPrevious={previous ? () => onChange(previous.value) : undefined}
      onNext={next ? () => onChange(next.value) : undefined}
      className="w-40"
    >
      {options[index].name}
    </PanelPager>
  )
}

/**
 * Carga de un panel con gráfica: un bloque del mismo alto que la gráfica (no salta al llegar los
 * datos) y, en la franja, una barra en lugar del título y la cifra.
 */
export function PanelChartSkeleton({ label, expanded, titleSlot }: {
  label: string
  expanded: boolean
  titleSlot: HTMLElement | null
}) {
  return (
    <>
      {titleSlot && createPortal(<Skeleton aria-hidden="true" className="h-6 w-44 max-w-full" />, titleSlot)}
      <div role="status" aria-label={`Cargando ${label}`} className={panelChartClass(expanded)}>
        <span className="sr-only">Cargando {label}…</span>
        <Skeleton aria-hidden="true" className="h-full w-full rounded-xl" />
      </div>
    </>
  )
}

/** Botón de ícono de la franja gris (junto a ampliar), con su pista: abre un detalle del indicador. */
export function BotonFranja({ pista, label, onClick, children }: {
  pista: string
  /** Nombre accesible, más largo que la pista si hace falta. */
  label: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Pista texto={pista}>
      <Button type="button" variant="ghost" size="sm" aria-label={label} onClick={onClick}
        className="w-(--control-height-sm) shrink-0 px-0 text-muted-foreground hover:text-foreground">
        {children}
      </Button>
    </Pista>
  )
}

export function PanelError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Alert variant="destructive" className="grid gap-3 p-4 [&>svg]:left-4 [&>svg]:top-4">
      <BadgeAlert className="size-4" aria-hidden="true" />
      <AlertDescription className="text-body-md">{message}</AlertDescription>
      <div>
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          <RotateCw aria-hidden="true" />Reintentar
        </Button>
      </div>
    </Alert>
  )
}

/** `size="sm"`: una línea con borde punteado, para indicadores sin registros en el periodo (la franja ya dice el total). */
export function PanelEmpty({ icon, title, hint, size = "md" }: { icon: ReactNode; title: string; hint?: string; size?: "md" | "sm" }) {
  if (size === "sm") {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-dashed px-(--card-padding) py-4 [&_svg]:size-4">
        {icon}
        <p className="min-w-0 text-body-md text-foreground">
          {title}
          {hint && <span className="text-muted-foreground"> {hint}</span>}
        </p>
      </div>
    )
  }
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed px-(--card-padding) py-10 text-center">
      {icon}
      <p className="text-body-md text-foreground">{title}</p>
      {hint && <p className="text-body-sm text-muted-foreground">{hint}</p>}
    </div>
  )
}

export interface PanelLegendItem {
  label: string
  color: string
  /** Serie secundaria (línea punteada o tendencia): cuadro solo con borde. */
  outline?: boolean
}

/** Leyenda de gráfica: cuadro de color y nombre, centrada bajo la gráfica. */
export function PanelLegend({ items, className }: { items: readonly PanelLegendItem[]; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap justify-center gap-x-4 gap-y-1 text-body-sm text-foreground", className)}>
      {items.map(({ label, color, outline }) => (
        <li key={label} className="flex items-center gap-1.5">
          <span
            className="size-2.5 shrink-0 rounded-sm border-2"
            style={{ borderColor: color, background: outline ? "transparent" : color }}
            aria-hidden="true"
          />
          {label}
        </li>
      ))}
    </ul>
  )
}

/** Clases del cuerpo de un panel: ampliado, ocupa el alto restante y hace scroll si no cabe. */
export const panelBodyClass = (expanded: boolean) =>
  cn("p-(--card-padding) pt-0", expanded && "flex min-h-0 flex-1 flex-col overflow-y-auto")

/**
 * Alto de una gráfica: fijo en la tarjeta, todo el espacio libre al ampliar. Por defecto el alto
 * único de Inicio, para que los paneles de un mismo renglón se vean iguales.
 */
export const panelChartClass = (expanded: boolean, height = "h-64 dense:h-56") =>
  expanded ? "min-h-64 flex-1" : height

export interface ExpandablePanelContext {
  expanded: boolean
  /** Botón de ampliar / reducir para las acciones del encabezado. */
  expandButton: ReactNode
  /** Con `hideTitle`, el lugar del título en la franja gris: el contenido pone ahí su encabezado. */
  titleSlot: HTMLElement | null
}

/**
 * Tarjeta de Inicio que se puede ampliar a pantalla completa. El contenido se pinta
 * igual en la tarjeta y en el diálogo; el estado del panel (filtros, pestañas) es el mismo.
 */
export function ExpandablePanel({ label, testId, variant = "card", headerActions, botones, hideTitle = false, children }: {
  /** Nombre del panel para el diálogo y el botón (p. ej. "Retardos"). */
  label: string
  testId?: string
  /** "band": marco exterior bg-muted con título + ampliar arriba y contenido en Card bg-card. */
  variant?: "card" | "band"
  /** Filtros de la franja ("band"): junto al título si cabe; en franjas angostas, en su propio renglón. */
  headerActions?: ReactNode
  /** Botones de ícono de la franja (BotonFranja): siempre junto a ampliar, también en franjas angostas. */
  botones?: ReactNode
  /**
   * Sin el nombre del panel en la franja gris: la ruta del header y la navegación interna ya lo
   * dicen. El contenido pone ahí su propio encabezado (`titleSlot`); al ampliar, el nombre vuelve.
   */
  hideTitle?: boolean
  children: (context: ExpandablePanelContext) => ReactNode
}) {
  const [expanded, setExpanded] = useState(false)
  const [titleSlot, setTitleSlot] = useState<HTMLDivElement | null>(null)
  const button = (isExpanded: boolean) => (
    <Button
      type="button"
      variant="ghost"
      size={variant === "band" ? "sm" : "icon"}
      className={cn("shrink-0", variant === "band" && "w-(--control-height-sm) px-0 text-muted-foreground hover:text-foreground")}
      aria-label={isExpanded ? `Reducir ${label}` : `Ampliar ${label} a pantalla completa`}
      onClick={() => setExpanded(!isExpanded)}
    >
      {isExpanded ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
    </Button>
  )

  const renderBand = (isExpanded: boolean) => (
    <div
      data-testid={isExpanded ? undefined : testId}
      className={cn(
        "@container bg-muted",
        isExpanded
          ? "flex min-h-0 flex-1 flex-col p-2 sm:p-3"
          // En una rejilla el renglón toma el alto del panel más alto: la tarjeta crece para llenarlo
          // y no queda franja gris vacía abajo.
          : "flex h-full flex-col rounded-xl border border-border p-1.5",
      )}
    >
      {/* Angosta (menos de 42rem): título y ampliar arriba, filtros debajo a todo el ancho; más
          ancha, todo en un renglón. En el teléfono los filtros son un solo botón corto: un renglón. */}
      <div className={cn(
        "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 py-1.5 pl-3.5 pr-1 @2xl:grid-cols-[minmax(0,1fr)_auto_auto]",
        Boolean(headerActions) && "max-md:grid-cols-[minmax(0,1fr)_auto_auto]",
      )}>
        {hideTitle && !isExpanded
          ? <div ref={setTitleSlot} className="min-w-0" />
          : <h2 className="min-w-0 truncate text-label-sm text-foreground">{label}</h2>}
        {headerActions && (
          <div className="col-span-2 row-start-2 flex min-w-0 flex-wrap items-center gap-1.5 max-md:col-span-1 max-md:col-start-2 max-md:row-start-1 @2xl:col-span-1 @2xl:col-start-2 @2xl:row-start-1 @2xl:justify-end">
            {headerActions}
          </div>
        )}
        <div className={cn("col-start-2 row-start-1 flex items-center gap-1.5 @2xl:col-start-3", Boolean(headerActions) && "max-md:col-start-3")}>
          {botones}
          {button(isExpanded)}
        </div>
      </div>
      <Card className={cn("flex-1 p-(--card-padding)", isExpanded && "flex min-h-0 flex-col overflow-y-auto")}>
        {children({ expanded: isExpanded, expandButton: null, titleSlot: hideTitle && !isExpanded ? titleSlot : null })}
      </Card>
    </div>
  )

  return (
    <>
      {variant === "band"
        ? renderBand(false)
        : <Card data-testid={testId}>{children({ expanded: false, expandButton: button(false), titleSlot: null })}</Card>}
      <Dialog open={expanded} onOpenChange={setExpanded}>
        <DialogContent
          raw
          className={cn(
            "inset-0 top-0 h-dvh max-h-none rounded-none safe-top safe-bottom sm:inset-0 sm:left-0 sm:top-0 sm:h-dvh sm:w-full sm:max-w-none sm:max-h-none sm:translate-x-0 sm:translate-y-0 sm:rounded-none",
            variant === "band" ? "bg-muted" : "bg-card",
          )}
        >
          <DialogTitle className="sr-only">{label}</DialogTitle>
          <DialogDescription className="sr-only">Vista ampliada de {label}.</DialogDescription>
          {expanded && (variant === "band"
            ? renderBand(true)
            : children({ expanded: true, expandButton: button(true), titleSlot: null }))}
        </DialogContent>
      </Dialog>
    </>
  )
}
