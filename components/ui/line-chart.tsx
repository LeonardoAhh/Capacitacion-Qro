"use client"

import { createPortal } from "react-dom"
import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react"
import { useTheme } from "@/components/theme-context"
import { REDUCED_MOTION_QUERY, useMediaQuery } from "@/lib/hooks/useMediaQuery"
import { cn } from "@/lib/utils"

/** Ancho que necesita una etiqueta de valor ("100%") para no encimarse con la vecina. */
const VALUE_LABEL_MIN_PX = 36

export interface LineSeries<T> {
  id: string
  label: string
  /** Color CSS (p. ej. "hsl(var(--chart-1))"). */
  color: string
  /** Valor numérico de cada dato; null u undefined omite ese punto. */
  getValue: (datum: T, index: number) => number | null | undefined
  /** "monotone" no sobrepasa mínimos ni máximos; "linear" une recto (p. ej. tendencias). */
  curve?: "monotone" | "linear"
  /** Relleno vertical degradado bajo la curva. */
  area?: boolean
  /** Opacidad superior del área (se desvanece a 0 en la base). */
  areaOpacity?: number
  /** Trazo punteado (p. ej. series secundarias o tendencias). */
  dashed?: boolean
  /**
   * Índice del primer dato de un periodo que sigue en curso (el mes o el año actual): desde el punto
   * anterior la línea va punteada, para que una caída por datos incompletos no se lea como real.
   */
  parcialDesde?: number
  strokeWidth?: number
  /** Muestra puntos en cada dato (true por defecto salvo en tendencias). */
  showDots?: boolean
  /** Omite los puntos cuyo valor es 0 (deja limpios los ceros en gráficas con varias series). */
  hideZeroDots?: boolean
  /** Atenúa la serie cuando otra está resaltada desde la leyenda. */
  dimmed?: boolean
  /** Punto hueco (borde de color y centro bg-card), útil para series punteadas. */
  hollowDots?: boolean
  /** Color individual por punto (p. ej. verde si cumple meta, rojo si queda debajo). */
  pointColor?: (datum: T, index: number) => string
  /** Etiqueta de valor sobre cada punto. */
  valueLabel?: (datum: T, index: number) => string | null
  /** Punto final destacado con halo suave (ideal en series individuales). */
  tip?: boolean
  /** Une puntos saltando valores nulos. */
  connectNulls?: boolean
  /** Participa en tooltip y punto activo (false para líneas de tendencia). */
  interactive?: boolean
}

export interface LineReference {
  value: number
  label?: string
}

export interface LineHeaderConfig<T> {
  title: string | ((activeDatum: T | null, activeIndex: number | null) => ReactNode)
  /** Valor principal: recibe el dato bajo el cursor (o null al soltarlo). */
  value: (activeDatum: T | null, activeIndex: number | null) => ReactNode
  /** Subtítulo discreto bajo la cifra (opcional). */
  caption?: (activeDatum: T | null, activeIndex: number | null) => ReactNode
  /** Acción, badge o desglose opcional a la derecha del encabezado. */
  trailing?: ReactNode | ((activeDatum: T | null, activeIndex: number | null) => ReactNode)
  /**
   * Título y cifra en una sola línea dentro de `container` (la franja gris de ExpandablePanel con
   * `hideTitle`); subtítulo y `trailing` se quedan arriba de la gráfica. Sin `container` (p. ej. al
   * ampliar), el encabezado se pinta normal.
   */
  inline?: boolean
  container?: HTMLElement | null
}

export interface SeriesLineChartProps<T> {
  data: readonly T[]
  series: readonly LineSeries<T>[]
  /** Etiqueta del eje X para cada dato. */
  getXLabel: (datum: T, index: number) => string
  /** Nombre accesible de la gráfica. */
  ariaLabel: string
  /** Encabezado KPI opcional que responde al hover y teclado. */
  header?: LineHeaderConfig<T>
  /** Límites fijos del eje Y; sin él se calculan con 12% de margen superior. */
  yDomain?: readonly [number, number]
  /** Marcas fijas del eje Y (también posicionan la grilla horizontal). */
  yTicks?: readonly number[]
  /** Formato de etiquetas del eje Y. */
  formatY?: (value: number) => string
  /** Permite decimales al generar marcas automáticas del eje Y. */
  allowDecimals?: boolean
  /** Línea horizontal de referencia (p. ej. Meta 80%). */
  referenceLine?: LineReference
  /** Tooltip personalizado; sin él se dibuja un resumen con las series interactivas. */
  renderTooltip?: (datum: T, index: number) => ReactNode
  /** Ancho mínimo por punto en px: activa scroll horizontal cuando hay muchas categorías. */
  minPointWidth?: number
  /** Inclina las etiquetas del eje X para nombres largos (p. ej. departamentos). */
  angledXLabels?: boolean
  /** Oculta las etiquetas visibles del eje X cuando el tooltip y el encabezado ya muestran el nombre. */
  hideXLabels?: boolean
  /** Clase de altura/tamaño del área de trazado (p. ej. "h-64" o flex-1 en vista ampliada). */
  plotClassName?: string
  /** Permite forzar el apagado de animaciones desde el padre. */
  animate?: boolean
  /** Notifica el dato bajo el cursor o teclado (null al soltarlo). */
  onActivePointChange?: (datum: T | null, index: number | null) => void
  className?: string
  testId?: string
}

interface PlotPoint {
  x: number
  y: number
  value: number
  index: number
}

const DEFAULT_AREA_OPACITY = 0.22
const GRID_DASH = "4 6"
const SERIES_DASH = "5 4"

function defaultFormatNumber(value: number): string {
  return value.toLocaleString("es-MX", { maximumFractionDigits: 1 })
}

/**
 * Calcula una escala vertical limpia (pasos 1, 2, 5 × 10^n) con ~12% de margen superior.
 */
function computeNiceScale(
  minVal: number,
  maxVal: number,
  allowDecimals: boolean,
  targetSteps = 4,
): { domain: [number, number]; ticks: number[] } {
  const low = Math.min(0, minVal)
  const paddedMax = maxVal <= 0 ? targetSteps : maxVal * 1.12
  const span = Math.max(paddedMax - low, allowDecimals ? 0.1 : targetSteps)
  const rawStep = span / targetSteps
  const power = Math.pow(10, Math.floor(Math.log10(rawStep)))
  const norm = rawStep / power
  const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10
  let step = niceNorm * power
  if (!allowDecimals) step = Math.max(1, Math.ceil(step))

  const niceMin = Math.floor(low / step) * step
  const niceMax = Math.max(niceMin + step, Math.ceil(paddedMax / step) * step)
  const ticks: number[] = []
  for (let v = niceMin; v <= niceMax + step * 0.001; v += step) {
    ticks.push(allowDecimals ? Number(v.toFixed(6)) : Math.round(v))
  }
  return { domain: [niceMin, niceMax], ticks }
}

/**
 * Curva cúbica monótona (Fritsch-Carlson): suaviza sin generar picos ni depresiones
 * artificiales fuera del rango real entre dos lecturas consecutivas.
 */
function buildMonotonePath(points: readonly PlotPoint[]): string {
  if (points.length === 0) return ""
  if (points.length === 1) return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`
  if (points.length === 2) {
    return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)} L ${points[1].x.toFixed(2)} ${points[1].y.toFixed(2)}`
  }

  const n = points.length
  const dx: number[] = new Array(n - 1)
  const slopes: number[] = new Array(n - 1)
  for (let i = 0; i < n - 1; i++) {
    dx[i] = Math.max(points[i + 1].x - points[i].x, 0.0001)
    slopes[i] = (points[i + 1].y - points[i].y) / dx[i]
  }

  const tangents: number[] = new Array(n)
  tangents[0] = slopes[0]
  tangents[n - 1] = slopes[n - 2]
  for (let i = 1; i < n - 1; i++) {
    if (slopes[i - 1] * slopes[i] <= 0) {
      tangents[i] = 0
    } else {
      const w1 = 2 * dx[i] + dx[i - 1]
      const w2 = dx[i] + 2 * dx[i - 1]
      tangents[i] = (w1 + w2) / (w1 / slopes[i - 1] + w2 / slopes[i])
    }
  }

  // Asegura monotonicidad estricta en cada intervalo.
  for (let i = 0; i < n - 1; i++) {
    const m = slopes[i]
    if (m === 0) {
      tangents[i] = 0
      tangents[i + 1] = 0
    } else {
      const a = tangents[i] / m
      const b = tangents[i + 1] / m
      const h = Math.hypot(a, b)
      if (h > 3) {
        const s = 3 / h
        tangents[i] = s * a * m
        tangents[i + 1] = s * b * m
      }
    }
  }

  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`
  for (let i = 0; i < n - 1; i++) {
    const p0 = points[i]
    const p1 = points[i + 1]
    const step = dx[i] / 3
    const cp1x = p0.x + step
    const cp1y = p0.y + tangents[i] * step
    const cp2x = p1.x - step
    const cp2y = p1.y - tangents[i + 1] * step
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`
  }
  return d
}

function buildLinearPath(points: readonly PlotPoint[]): string {
  if (points.length === 0) return ""
  return points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(" ")
}

function buildAreaPath(points: readonly PlotPoint[], baselineY: number, curve: "monotone" | "linear"): string {
  if (points.length < 2) return ""
  const line = curve === "linear" ? buildLinearPath(points) : buildMonotonePath(points)
  const first = points[0]
  const last = points[points.length - 1]
  return `${line} L ${last.x.toFixed(2)} ${baselineY.toFixed(2)} L ${first.x.toFixed(2)} ${baselineY.toFixed(2)} Z`
}

/**
 * Gráfica de línea y área para series históricas o por categoría, en SVG nativo.
 * Grilla punteada horizontal, curva monótona con degradado opcional, punto final con halo,
 * encabezado KPI reactivo y lectura por cursor o teclas de flecha.
 */
export function SeriesLineChart<T>({
  data,
  series,
  getXLabel,
  ariaLabel,
  header,
  yDomain,
  yTicks,
  formatY = defaultFormatNumber,
  allowDecimals = true,
  referenceLine,
  renderTooltip,
  minPointWidth,
  angledXLabels = false,
  hideXLabels = false,
  plotClassName = "h-64",
  animate = true,
  onActivePointChange,
  className,
  testId,
}: SeriesLineChartProps<T>) {
  const uid = useId().replace(/:/g, "")
  const containerRef = useRef<HTMLDivElement>(null)
  const tooltipRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 })
  const [activeIndex, setActiveIndex] = useState<number | null>(null)
  const activeIndexRef = useRef<number | null>(null)

  const prefersReduced = useMediaQuery(REDUCED_MOTION_QUERY)
  const { reducedMotion } = useTheme()
  const skipMotion = !animate || prefersReduced || reducedMotion

  useLayoutEffect(() => {
    const el = containerRef.current
    if (!el) return
    const measure = () => {
      const rect = el.getBoundingClientRect()
      setSize(prev => (
        Math.abs(prev.width - rect.width) < 0.5 && Math.abs(prev.height - rect.height) < 0.5
          ? prev
          : { width: rect.width, height: rect.height }
      ))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const safeActiveIndex = activeIndex !== null && activeIndex >= 0 && activeIndex < data.length ? activeIndex : null
  const activeDatum = safeActiveIndex !== null ? data[safeActiveIndex] : null

  const { domainMin, domainMax, ticks } = useMemo(() => {
    if (yDomain && yTicks) {
      return { domainMin: yDomain[0], domainMax: yDomain[1], ticks: [...yTicks] }
    }
    let min = Infinity
    let max = -Infinity
    for (const s of series) {
      for (let i = 0; i < data.length; i++) {
        const v = s.getValue(data[i], i)
        if (typeof v === "number" && Number.isFinite(v)) {
          if (v < min) min = v
          if (v > max) max = v
        }
      }
    }
    if (referenceLine && Number.isFinite(referenceLine.value)) {
      if (referenceLine.value < min) min = referenceLine.value
      if (referenceLine.value > max) max = referenceLine.value
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      min = 0
      max = 4
    }
    if (yDomain) {
      const computed = computeNiceScale(yDomain[0], yDomain[1], allowDecimals)
      return { domainMin: yDomain[0], domainMax: yDomain[1], ticks: yTicks ? [...yTicks] : computed.ticks }
    }
    if (yTicks && yTicks.length > 0) {
      return {
        domainMin: Math.min(...yTicks),
        domainMax: Math.max(...yTicks),
        ticks: [...yTicks],
      }
    }
    const nice = computeNiceScale(min, max, allowDecimals)
    return { domainMin: nice.domain[0], domainMax: nice.domain[1], ticks: nice.ticks }
  }, [data, series, yDomain, yTicks, allowDecimals, referenceLine])

  const hasValueLabels = useMemo(() => series.some(s => Boolean(s.valueLabel)), [series])
  const hasTip = useMemo(() => series.some(s => Boolean(s.tip)), [series])
  const maxTickChars = useMemo(
    () => Math.max(2, ...ticks.map(t => formatY(t).length)),
    [ticks, formatY],
  )

  const minSvgWidth = minPointWidth ? data.length * minPointWidth : 0
  const svgWidth = Math.max(size.width, minSvgWidth)
  const svgHeight = size.height

  const padTop = hasValueLabels ? 28 : 14
  const padRight = hasValueLabels ? 24 : hasTip ? 16 : 12
  const padBottom = hideXLabels ? 12 : angledXLabels ? 72 : 28
  const padLeft = Math.max(36, maxTickChars * 8 + 12)

  const plotW = Math.max(0, svgWidth - padLeft - padRight)
  const plotH = Math.max(0, svgHeight - padTop - padBottom)
  const flushEdges = !angledXLabels && !minPointWidth && !hasValueLabels
  // Con etiquetas inclinadas (-35°), el primer nombre se extiende a la izquierda: se reserva margen para no recortarlo.
  const xInset = data.length <= 1 || flushEdges
    ? 0
    : !hideXLabels && angledXLabels
      ? Math.max(44, Math.min(60, plotW * 0.06))
      : Math.min(20, plotW * 0.04)

  const xOf = useCallback((index: number) => {
    if (data.length <= 1) return padLeft + plotW / 2
    const usable = Math.max(1, plotW - xInset * 2)
    return padLeft + xInset + (index / (data.length - 1)) * usable
  }, [data.length, padLeft, plotW, xInset])

  const yOf = useCallback((value: number) => {
    const span = domainMax - domainMin || 1
    const ratio = (value - domainMin) / span
    return padTop + plotH - Math.min(1, Math.max(0, ratio)) * plotH
  }, [domainMin, domainMax, padTop, plotH])

  const renderedSeries = useMemo(() => {
    if (plotW <= 0 || plotH <= 0) return []
    return series.map(s => {
      const segments: PlotPoint[][] = []
      const allPoints: PlotPoint[] = []
      let current: PlotPoint[] = []

      for (let i = 0; i < data.length; i++) {
        const raw = s.getValue(data[i], i)
        if (typeof raw === "number" && Number.isFinite(raw)) {
          const pt: PlotPoint = { x: xOf(i), y: yOf(raw), value: raw, index: i }
          allPoints.push(pt)
          current.push(pt)
        } else if (!s.connectNulls && current.length > 0) {
          segments.push(current)
          current = []
        }
      }
      if (current.length > 0) segments.push(current)
      return { config: s, segments, allPoints }
    })
  }, [series, data, plotW, plotH, xOf, yOf])

  // Evita encimar etiquetas en el eje X cuando hay muchos puntos en poco ancho.
  const xTickIndices = useMemo(() => {
    if (data.length === 0) return new Set<number>()
    if (angledXLabels || data.length <= 4 || plotW <= 0) {
      return new Set(data.map((_, i) => i))
    }
    const maxChars = Math.max(4, ...data.map((d, i) => getXLabel(d, i).length))
    const labelWidth = maxChars * 8 + 20
    const maxTicks = Math.max(2, Math.min(data.length, Math.floor(plotW / labelWidth)))
    if (data.length <= maxTicks) return new Set(data.map((_, i) => i))
    const indices = new Set<number>([0, data.length - 1])
    const steps = maxTicks - 1
    for (let s = 1; s < steps; s++) {
      indices.add(Math.round((s / steps) * (data.length - 1)))
    }
    return indices
  }, [angledXLabels, data, getXLabel, plotW])

  // Etiquetas de valor ("91%"): si no caben todas sin encimarse, una sí y otra no (o más espaciadas);
  // el punto activo y el último siempre la muestran, y el tooltip da el valor de cualquiera.
  const valueLabelStep = hasValueLabels && plotW > 0 && data.length > 1
    ? Math.max(1, Math.ceil(VALUE_LABEL_MIN_PX / (plotW / (data.length - 1))))
    : 1

  const interactiveSeries = useMemo(
    () => series.filter(s => s.interactive !== false),
    [series],
  )

  const updateActive = useCallback((next: number | null) => {
    if (activeIndexRef.current === next) return
    activeIndexRef.current = next
    setActiveIndex(next)
    const datum = next !== null && next >= 0 && next < data.length ? data[next] : null
    onActivePointChange?.(datum, datum ? next : null)
  }, [data, onActivePointChange])

  const handlePointerMove = useCallback((event: PointerEvent<SVGSVGElement>) => {
    if (data.length === 0 || plotW <= 0) return
    const rect = event.currentTarget.getBoundingClientRect()
    const relX = event.clientX - rect.left
    if (data.length === 1) {
      updateActive(0)
      return
    }
    const usable = Math.max(1, plotW - xInset * 2)
    const raw = ((relX - padLeft - xInset) / usable) * (data.length - 1)
    const clamped = Math.max(0, Math.min(data.length - 1, Math.round(raw)))
    updateActive(clamped)
  }, [data.length, plotW, xInset, padLeft, updateActive])

  const handleKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (data.length === 0) return
    if (event.key === "ArrowRight") {
      event.preventDefault()
      updateActive(safeActiveIndex === null ? 0 : Math.min(data.length - 1, safeActiveIndex + 1))
    } else if (event.key === "ArrowLeft") {
      event.preventDefault()
      updateActive(safeActiveIndex === null ? data.length - 1 : Math.max(0, safeActiveIndex - 1))
    } else if (event.key === "Home") {
      event.preventDefault()
      updateActive(0)
    } else if (event.key === "End") {
      event.preventDefault()
      updateActive(data.length - 1)
    } else if (event.key === "Escape") {
      updateActive(null)
    }
  }, [data.length, safeActiveIndex, updateActive])

  const activeX = safeActiveIndex !== null ? xOf(safeActiveIndex) : null
  const activeFlipLeft = activeX !== null && svgWidth > 0 && activeX > svgWidth * 0.58

  // Coloca el tooltip en coordenadas de ventana (portal en body) para que ningún overflow lo corte.
  useLayoutEffect(() => {
    const tip = tooltipRef.current
    const box = containerRef.current
    if (!tip || !box || activeX === null) return
    const rect = box.getBoundingClientRect()
    const tipRect = tip.getBoundingClientRect()
    const anchorX = rect.left + activeX
    const margin = 8
    const gap = 12
    const fitsRight = anchorX + gap + tipRect.width <= window.innerWidth - margin
    const preferLeft = activeFlipLeft || !fitsRight
    const left = preferLeft
      ? Math.max(margin, anchorX - tipRect.width - gap)
      : Math.min(window.innerWidth - tipRect.width - margin, anchorX + gap)
    const top = Math.max(margin, Math.min(window.innerHeight - tipRect.height - margin, rect.top + margin))
    tip.style.left = `${Math.round(left)}px`
    tip.style.top = `${Math.round(top)}px`
    tip.style.visibility = "visible"
  }, [activeX, activeFlipLeft, safeActiveIndex, data])

  const activeSummary = useMemo(() => {
    if (safeActiveIndex === null || !activeDatum) return ariaLabel
    const xText = getXLabel(activeDatum, safeActiveIndex)
    const parts = interactiveSeries
      .map(s => {
        const v = s.getValue(activeDatum, safeActiveIndex)
        return typeof v === "number" && Number.isFinite(v) ? `${s.label}: ${formatY(v)}` : null
      })
      .filter(Boolean)
    return parts.length ? `${ariaLabel}. ${xText}, ${parts.join(", ")}` : `${ariaLabel}. ${xText}`
  }, [safeActiveIndex, activeDatum, ariaLabel, getXLabel, interactiveSeries, formatY])

  const baselineY = padTop + plotH
  const headerTitle = header ? (typeof header.title === "function" ? header.title(activeDatum, safeActiveIndex) : header.title) : null
  const headerCaption = header?.caption ? header.caption(activeDatum, safeActiveIndex) : null
  // Título y cifra en la franja gris del panel (ExpandablePanel hideTitle); sin ese lugar, encabezado normal.
  const enFranja = Boolean(header?.inline && header.container)
  const headerTrailing = header?.trailing
    ? (typeof header.trailing === "function" ? header.trailing(activeDatum, safeActiveIndex) : header.trailing)
    : null

  return (
    // step-enter: al montarse (p. ej. al reemplazar el skeleton de carga) entra con un fundido corto.
    <div data-testid={testId} className={cn("flex min-w-0 flex-col gap-4", !skipMotion && "step-enter", className)}>
      {/* En la franja gris del panel: solo título y cifra, en una línea; el detalle se queda abajo. */}
      {enFranja && header && createPortal(
        <p className="flex min-w-0 items-baseline gap-2 whitespace-nowrap">
          <span className="truncate text-label-sm text-muted-foreground">{headerTitle}</span>
          <span className="text-heading-md text-foreground">{header.value(activeDatum, safeActiveIndex)}</span>
        </p>,
        header.container!,
      )}
      {enFranja ? (headerCaption || headerTrailing) && (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          {headerCaption && <p className="text-body-sm text-muted-foreground">{headerCaption}</p>}
          {headerTrailing && <div className="ml-auto shrink-0">{headerTrailing}</div>}
        </div>
      ) : header && (
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <p className="text-body-sm text-muted-foreground">{headerTitle}</p>
            <p className="text-heading-lg text-foreground">
              {header.value(activeDatum, safeActiveIndex)}
            </p>
            {headerCaption && (
              <p className="mt-0.5 text-body-sm text-muted-foreground">{headerCaption}</p>
            )}
          </div>
          {headerTrailing && <div className="shrink-0">{headerTrailing}</div>}
        </div>
      )}

      <div className={cn("w-full overflow-x-auto", plotClassName.includes("flex-1") && "flex min-h-0 flex-1 flex-col")}>
        <div
          ref={containerRef}
          tabIndex={data.length > 0 ? 0 : undefined}
          role="img"
          aria-label={activeSummary}
          onKeyDown={handleKeyDown}
          onBlur={() => updateActive(null)}
          className={cn(
            "relative w-full select-none rounded-md text-muted-foreground focus-inset",
            plotClassName,
          )}
          style={minSvgWidth > 0 ? { minWidth: minSvgWidth } : undefined}
        >
          {svgWidth > 0 && svgHeight > 0 && (
            <svg
              width={svgWidth}
              height={svgHeight}
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="block overflow-visible"
              onPointerMove={handlePointerMove}
              onPointerLeave={() => updateActive(null)}
            >
              <defs>
                {renderedSeries.map(({ config }, seriesIdx) => {
                  if (!config.area) return null
                  const topOpacity = config.areaOpacity ?? DEFAULT_AREA_OPACITY
                  return (
                    <linearGradient key={config.id} id={`${uid}-grad-${seriesIdx}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={config.color} stopOpacity={topOpacity} />
                      <stop offset="68%" stopColor={config.color} stopOpacity={topOpacity * 0.25} />
                      <stop offset="100%" stopColor={config.color} stopOpacity={0} />
                    </linearGradient>
                  )
                })}
              </defs>

              {/* Grilla horizontal punteada + etiquetas Y */}
              {ticks.map(tick => {
                const y = yOf(tick)
                return (
                  <g key={tick}>
                    <line
                      x1={padLeft}
                      x2={svgWidth - padRight}
                      y1={y}
                      y2={y}
                      stroke="hsl(var(--border))"
                      strokeOpacity={0.6}
                      strokeWidth={1}
                      strokeDasharray={GRID_DASH}
                    />
                    <text
                      x={padLeft - 10}
                      y={y}
                      dy="0.32em"
                      textAnchor="end"
                      className="fill-current text-body-sm"
                    >
                      {formatY(tick)}
                    </text>
                  </g>
                )
              })}

              {/* Línea de referencia opcional (p. ej. Meta %) */}
              {referenceLine && (
                <g>
                  <line
                    x1={padLeft}
                    x2={svgWidth - padRight}
                    y1={yOf(referenceLine.value)}
                    y2={yOf(referenceLine.value)}
                    stroke="hsl(var(--muted-foreground))"
                    strokeWidth={1}
                    strokeDasharray="4 4"
                  />
                  {referenceLine.label && (
                    <text
                      x={svgWidth - padRight}
                      y={yOf(referenceLine.value) - 6}
                      textAnchor="end"
                      className="fill-current text-body-sm"
                    >
                      {referenceLine.label}
                    </text>
                  )}
                </g>
              )}

              {/* Etiquetas del eje X */}
              {!hideXLabels && data.map((datum, index) => {
                if (!xTickIndices.has(index)) return null
                const x = xOf(index)
                const label = getXLabel(datum, index)
                if (angledXLabels) {
                  return (
                    <text
                      key={index}
                      x={x}
                      y={baselineY + 14}
                      textAnchor="end"
                      transform={`rotate(-35 ${x} ${baselineY + 14})`}
                      className="fill-current text-body-sm"
                    >
                      {label}
                    </text>
                  )
                }
                const anchor = flushEdges && data.length > 1
                  ? (index === 0 ? "start" : index === data.length - 1 ? "end" : "middle")
                  : "middle"
                return (
                  <text
                    key={index}
                    x={x}
                    y={baselineY + 20}
                    textAnchor={anchor}
                    className="fill-current text-body-sm"
                  >
                    {label}
                  </text>
                )
              })}

              {/* Guía vertical del punto bajo el cursor */}
              {activeX !== null && (
                <line
                  x1={activeX}
                  x2={activeX}
                  y1={padTop}
                  y2={baselineY}
                  stroke="hsl(var(--border))"
                  strokeWidth={1}
                />
              )}

              {/* Áreas y líneas de cada serie */}
              {renderedSeries.map(({ config, segments, allPoints }, seriesIdx) => {
                const curve = config.curve ?? "monotone"
                const showDots = config.showDots ?? Boolean(config.pointColor || config.hollowDots || config.valueLabel)
                const lastPoint = allPoints[allPoints.length - 1]

                return (
                  <g
                    key={config.id}
                    className={cn(!skipMotion && "tabs-content-enter")}
                    style={{
                      opacity: config.dimmed ? 0.16 : 1,
                      transition: skipMotion ? undefined : "opacity var(--motion-fast-duration) ease",
                    }}
                  >
                    {config.area && segments.map((seg, segIdx) => (
                      seg.length >= 2 ? (
                        <path
                          key={`area-${segIdx}`}
                          d={buildAreaPath(seg, baselineY, curve)}
                          fill={`url(#${uid}-grad-${seriesIdx})`}
                        />
                      ) : null
                    ))}

                    {segments.flatMap((seg, segIdx) => {
                      const desde = config.parcialDesde
                      // Con periodo en curso, el tramo que llega a él va aparte y punteado.
                      const tramos = desde === undefined
                        ? [{ pts: seg, punteado: config.dashed }]
                        : [
                          { pts: seg.filter(pt => pt.index < desde), punteado: config.dashed },
                          { pts: seg.filter(pt => pt.index >= desde - 1), punteado: true },
                        ]
                      return tramos.filter(t => t.pts.length >= 2).map((t, tIdx) => (
                        <path
                          key={`line-${segIdx}-${tIdx}`}
                          d={curve === "linear" ? buildLinearPath(t.pts) : buildMonotonePath(t.pts)}
                          fill="none"
                          stroke={config.color}
                          strokeWidth={config.strokeWidth ?? 2.25}
                          strokeDasharray={t.punteado ? SERIES_DASH : undefined}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      ))
                    })}

                    {/* Puntos por dato (cuando la serie usa puntos de estado, huecos o etiquetas) */}
                    {showDots && allPoints.map(pt => {
                      const isActive = safeActiveIndex === pt.index && config.interactive !== false
                      if (config.hideZeroDots && pt.value === 0 && !isActive) return null
                      const isTip = Boolean(config.tip && lastPoint && pt.index === lastPoint.index)
                      const ptColor = config.pointColor ? config.pointColor(data[pt.index], pt.index) : config.color
                      const visible = isActive || pt.index % valueLabelStep === 0 || pt.index === data.length - 1
                      const label = config.valueLabel && visible ? config.valueLabel(data[pt.index], pt.index) : null

                      return (
                        <g key={pt.index}>
                          {isTip && (
                            <circle
                              cx={pt.x}
                              cy={pt.y}
                              r={11}
                              fill={ptColor}
                              fillOpacity={0.18}
                            />
                          )}
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={isActive ? 5.5 : isTip ? 4.5 : config.hideZeroDots ? 3 : 3.5}
                            fill={config.hollowDots && !isActive ? "var(--card-surface)" : ptColor}
                            stroke={isActive || config.hideZeroDots ? "var(--card-surface)" : config.hollowDots ? ptColor : "none"}
                            strokeWidth={isActive || config.hollowDots ? 2 : config.hideZeroDots ? 1.5 : 0}
                          />
                          {label && (
                            <text
                              x={pt.x}
                              y={pt.y - 11}
                              textAnchor="middle"
                              className="fill-foreground text-label-sm"
                            >
                              {label}
                            </text>
                          )}
                        </g>
                      )
                    })}

                    {/* Punto final destacado (tip) cuando no se dibujan puntos intermedios */}
                    {!showDots && config.tip && lastPoint && (() => {
                      const ptColor = config.pointColor ? config.pointColor(data[lastPoint.index], lastPoint.index) : config.color
                      return (
                        <g>
                          <circle
                            cx={lastPoint.x}
                            cy={lastPoint.y}
                            r={11}
                            fill={ptColor}
                            fillOpacity={0.18}
                          />
                          <circle
                            cx={lastPoint.x}
                            cy={lastPoint.y}
                            r={4.5}
                            fill={ptColor}
                          />
                        </g>
                      )
                    })()}

                    {/* Punto activo bajo el cursor cuando showDots está apagado */}
                    {!showDots && config.interactive !== false && safeActiveIndex !== null && (() => {
                      const pt = allPoints.find(p => p.index === safeActiveIndex)
                      if (!pt) return null
                      const ptColor = config.pointColor ? config.pointColor(data[pt.index], pt.index) : config.color
                      return (
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={5}
                          fill={ptColor}
                          stroke="var(--card-surface)"
                          strokeWidth={2}
                        />
                      )
                    })()}
                  </g>
                )
              })}
            </svg>
          )}

          {/* Tooltip flotante en portal (body): nunca lo recorta el overflow del contenedor ni de AutoHeight. */}
          {typeof document !== "undefined" && safeActiveIndex !== null && activeDatum !== null && activeX !== null && createPortal(
            <div
              ref={tooltipRef}
              className="pointer-events-none fixed left-0 top-0 z-(--z-superpuesto)"
              style={{ visibility: "hidden" }}
            >
              {renderTooltip ? (
                renderTooltip(activeDatum, safeActiveIndex)
              ) : (
                <div className="min-w-40 ui-floating-surface bg-popover p-3 text-body-sm text-popover-foreground">
                  <p className="mb-1.5 text-label-sm text-foreground">{getXLabel(activeDatum, safeActiveIndex)}</p>
                  <ul className="space-y-1">
                    {interactiveSeries.map(s => {
                      const v = s.getValue(activeDatum, safeActiveIndex)
                      if (typeof v !== "number" || !Number.isFinite(v)) return null
                      const dotColor = s.pointColor ? s.pointColor(activeDatum, safeActiveIndex) : s.color
                      return (
                        <li key={s.id} className="flex items-center justify-between gap-4">
                          <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
                            <span className="size-2 shrink-0 rounded-sm" style={{ background: dotColor }} aria-hidden="true" />
                            <span className="truncate">{s.label}</span>
                          </span>
                          <span className="font-medium text-foreground">{formatY(v)}</span>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}
            </div>,
            document.body,
          )}
        </div>
      </div>
    </div>
  )
}
