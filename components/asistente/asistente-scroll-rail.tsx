"use client"

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { ArrowDown } from "lucide-react"
import { useAppReducedMotion } from "@/components/app-transition"
import { MOTION, SPRINGS } from "@/lib/motion"
import { cn } from "@/lib/utils"
import { Pista } from "@/components/ui/tooltip"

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
  respondiendo = false,
}: {
  children: ReactNode
  className?: string
  ancla?: string
  /** Mientras llega una respuesta, el botón de ir al final muestra tres puntos en lugar de la flecha. */
  respondiendo?: boolean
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

  /** Mide la posición para el riel. Solo baja al final (`seguir`) cuando cambia el contenido o el
   *  tamaño, nunca al desplazarse: si no, cada paso corto de la rueda hacia arriba se deshacía. */
  const syncMetrics = useCallback((seguir = true) => {
    const el = scrollRef.current
    if (!el) return
    if (seguir && pegadoRef.current) el.scrollTop = el.scrollHeight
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
      syncMetrics(false)
      setScrolling(true)
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current)
      hideTimerRef.current = window.setTimeout(() => setScrolling(false), 900)
    }

    // Girar la rueda hacia arriba (o tocar y arrastrar) es querer leer: deja de seguir el final al
    // instante, aunque el primer paso no haya salido aún de CERCA_DEL_FINAL.
    const soltar = (event: WheelEvent) => { if (event.deltaY < 0) pegadoRef.current = false }
    const soltarToque = () => { pegadoRef.current = false }

    const seguirContenido = () => syncMetrics()
    const resizeObserver = new ResizeObserver(seguirContenido)
    resizeObserver.observe(el)
    const mutationObserver = new MutationObserver(seguirContenido)
    mutationObserver.observe(el, { childList: true, subtree: true, characterData: true })
    el.addEventListener("scroll", onScroll, { passive: true })
    el.addEventListener("wheel", soltar, { passive: true })
    el.addEventListener("touchmove", soltarToque, { passive: true })

    const raf = window.requestAnimationFrame(seguirContenido)
    return () => {
      window.cancelAnimationFrame(raf)
      el.removeEventListener("scroll", onScroll)
      el.removeEventListener("wheel", soltar)
      el.removeEventListener("touchmove", soltarToque)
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

      {/* Ir al final: solo el ícono en un círculo flotante; entra desde abajo y sale igual. */}
      <AnimatePresence>
        {metrics.scrollable && lejos && (
          <Pista texto={"Ir al final"}><motion.button
            key="ir-al-final"
            type="button"
            aria-label={respondiendo ? "Ir al final, respondiendo" : "Ir al final"}
            onClick={() => irAlFinal(reduced ? "auto" : "smooth")}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.8 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.8 }}
            whileHover={reduced ? undefined : { y: -2 }}
            whileTap={reduced ? undefined : { scale: 0.92 }}
            transition={reduced ? { duration: 0 } : SPRINGS.chip}
            className="touch-target absolute bottom-3 left-1/2 z-10 -ml-4.5 grid size-9 place-items-center rounded-md border bg-card text-foreground shadow-(--floating-shadow) hover:shadow-(--floating-shadow-hover)"
          >
            <AnimatePresence mode="wait" initial={false}>
              {respondiendo ? (
                <motion.span
                  key="puntos"
                  className="flex items-center gap-0.5"
                  initial={reduced ? false : { opacity: 0, scale: 0.6 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={reduced ? undefined : { opacity: 0, scale: 0.6 }}
                  aria-hidden="true"
                >
                  {[0, 1, 2].map(i => (
                    <motion.span
                      key={i}
                      className="size-1 rounded-sm bg-primary"
                      animate={reduced ? undefined : { opacity: [0.35, 1, 0.35] }}
                      transition={{ duration: MOTION.latido, repeat: Infinity, delay: i * 0.15, ease: "easeInOut" }}
                    />
                  ))}
                </motion.span>
              ) : (
                <motion.span
                  key="flecha"
                  initial={reduced ? false : { opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? undefined : { opacity: 0, y: 4 }}
                  aria-hidden="true"
                >
                  <ArrowDown className="size-4" />
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button></Pista>
        )}
      </AnimatePresence>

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
                  "block rounded-sm transition-[height,background-color] duration-(--motion-fast-duration)",
                  isActive
                    ? "h-3 w-1 bg-primary"
                    : isNear
                      ? "size-1 bg-muted-foreground"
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
