"use client"

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { ArrowDown } from "lucide-react"
import { useAppReducedMotion } from "@/components/app-transition"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const DOT_COUNT = 12
/** A esta distancia del final (px) se considera que la persona está leyendo lo último. */
const CERCA_DEL_FINAL = 48

/**
 * Contenedor con scroll sin barra nativa y riel lateral punteado interactivo:
 * aparece solo cuando hay desborde, resalta la posición actual y permite saltar o arrastrar.
 * Sigue la respuesta mientras llega solo si la persona está al final; si subió a leer, la deja
 * ahí y ofrece "Ir al final". Al cambiar `ancla` (una pregunta nueva) vuelve al final.
 */
export function AsistenteScrollArea({
  children,
  className,
  ancla,
}: {
  children: ReactNode
  className?: string
  ancla?: string
}) {
  const reduced = useAppReducedMotion()
  const pegadoRef = useRef(true)
  const [lejos, setLejos] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const railRef = useRef<HTMLDivElement>(null)
  const hideTimerRef = useRef<number | null>(null)
  const scrubbingRef = useRef(false)

  const [metrics, setMetrics] = useState({ scrollable: false, ratio: 1 })
  const [scrolling, setScrolling] = useState(false)

  const irAlFinal = useCallback((behavior: ScrollBehavior) => {
    const el = scrollRef.current
    if (!el) return
    pegadoRef.current = true
    setLejos(false)
    el.scrollTo({ top: el.scrollHeight, behavior })
  }, [])

  const syncMetrics = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    if (pegadoRef.current) el.scrollTop = el.scrollHeight
    const maxScroll = el.scrollHeight - el.clientHeight
    const scrollable = maxScroll > 12
    const ratio = scrollable ? Math.min(1, Math.max(0, el.scrollTop / maxScroll)) : 1
    setMetrics(prev => (
      prev.scrollable === scrollable && Math.abs(prev.ratio - ratio) < 0.01
        ? prev
        : { scrollable, ratio }
    ))
  }, [])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return

    const onScroll = () => {
      const cerca = el.scrollHeight - el.scrollTop - el.clientHeight < CERCA_DEL_FINAL
      pegadoRef.current = cerca
      setLejos(!cerca)
      syncMetrics()
      setScrolling(true)
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current)
      hideTimerRef.current = window.setTimeout(() => setScrolling(false), 900)
    }

    const resizeObserver = new ResizeObserver(syncMetrics)
    resizeObserver.observe(el)
    const mutationObserver = new MutationObserver(syncMetrics)
    mutationObserver.observe(el, { childList: true, subtree: true, characterData: true })
    el.addEventListener("scroll", onScroll, { passive: true })

    const raf = window.requestAnimationFrame(syncMetrics)
    return () => {
      window.cancelAnimationFrame(raf)
      el.removeEventListener("scroll", onScroll)
      resizeObserver.disconnect()
      mutationObserver.disconnect()
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current)
    }
  }, [syncMetrics])

  useEffect(() => {
    if (ancla !== undefined) irAlFinal(reduced ? "auto" : "smooth")
  }, [ancla, irAlFinal, reduced])

  const scrollToClientY = useCallback((clientY: number) => {
    const el = scrollRef.current
    const rail = railRef.current
    if (!el || !rail) return
    const rect = rail.getBoundingClientRect()
    const pct = Math.min(1, Math.max(0, (clientY - rect.top) / Math.max(rect.height, 1)))
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight)
    el.scrollTop = pct * maxScroll
  }, [])

  const activeIndex = Math.round(metrics.ratio * (DOT_COUNT - 1))

  return (
    <div className={cn("relative min-h-0 flex-1", className)}>
      <div
        ref={scrollRef}
        className={cn(
          "assistant-scroll-area h-full overflow-y-auto overscroll-contain",
          metrics.scrollable && "pr-4",
        )}
      >
        {children}
      </div>

      {metrics.scrollable && lejos && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => irAlFinal(reduced ? "auto" : "smooth")}
          className="absolute bottom-2 left-1/2 z-10 -translate-x-1/2 shadow-(--floating-shadow)"
        >
          <ArrowDown className="size-3.5" aria-hidden="true" />
          Ir al final
        </Button>
      )}

      {metrics.scrollable && (
        <div
          ref={railRef}
          aria-hidden="true"
          onPointerDown={event => {
            scrubbingRef.current = true
            event.currentTarget.setPointerCapture(event.pointerId)
            scrollToClientY(event.clientY)
          }}
          onPointerMove={event => {
            if (!scrubbingRef.current) return
            scrollToClientY(event.clientY)
          }}
          onPointerUp={event => {
            scrubbingRef.current = false
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId)
            }
          }}
          onPointerCancel={() => {
            scrubbingRef.current = false
          }}
          className={cn(
            "absolute inset-y-3 right-0.5 z-10 flex w-3 cursor-pointer touch-none flex-col items-center justify-center gap-1.5 transition-opacity duration-(--motion-base-duration)",
            scrolling ? "opacity-100" : "opacity-45 hover:opacity-100",
          )}
        >
          {Array.from({ length: DOT_COUNT }, (_, idx) => {
            const dist = Math.abs(idx - activeIndex)
            const isActive = dist === 0
            const isNear = dist === 1
            return (
              <span
                key={idx}
                className={cn(
                  "block rounded-sm transition-all duration-(--motion-fast-duration)",
                  isActive
                    ? "h-3 w-1 bg-primary"
                    : isNear
                      ? "size-1 bg-muted-foreground/70"
                      : "size-1 bg-border",
                )}
              />
            )
          })}
        </div>
      )}
    </div>
  )
}
