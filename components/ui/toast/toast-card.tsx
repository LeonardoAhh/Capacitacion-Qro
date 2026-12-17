"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { NOTICE_TONE_CLASS, type NoticeTone } from "@/components/ui/notice-icon"
import { MOTION } from "@/lib/motion"
import { cn } from "@/lib/utils"
import { tramar } from "./dither"
import { DitherText } from "./dither-text"
import { DitherTimer } from "./dither-timer"
import { ToastMark } from "./toast-mark"
import { removeToast, closeToast, type ToastData, type ToastEffect, type ToastId, type ToastKind } from "./toast-store"

const TONE: Record<ToastKind, NoticeTone> = {
  success: "success",
  error: "error",
  warning: "warning",
  info: "info",
  loading: "neutral",
}

/** Lo que tarda la tarjeta en irse (desvanecerse o tramarse) después de disolverse el texto. */
const EXIT_MS = MOTION.fast * 1000
/** Lo que tarda la tarjeta en tramarse al llegar con `materialize`. */
const MATERIALIZE_MS = MOTION.layout * 1000
/** Arrastre de lado que descarta el toast; un gesto rápido (px/ms) descarta con menos. */
const DESCARTE_PX = 80
const DESCARTE_VELOCIDAD = 0.5
const DESCARTE_MIN_PX = 16

export interface ToastPlacement {
  /** 0 es el de enfrente. */
  index: number
  y: number
  scale: number
  /** Alto forzado (los de atrás toman el del de enfrente al estar juntos). */
  height?: number
  /** Los de atrás solo asoman el borde: su contenido no se ve. */
  covered: boolean
}

interface ToastCardProps {
  toast: ToastData
  effect: ToastEffect
  anchor: "top" | "bottom"
  placement: ToastPlacement
  paused: boolean
  reducedMotion: boolean
  onHeight: (id: ToastId, height: number) => void
}

export function ToastCard({ toast, effect, anchor, placement, paused, reducedMotion, onHeight }: ToastCardProps) {
  const toneClass = NOTICE_TONE_CLASS[TONE[toast.kind]]
  const materialize = effect === "materialize" && !reducedMotion
  const [mounted, setMounted] = useState(false)
  // Con materialize el texto espera a que la tarjeta termine de tramarse.
  const [cardReady, setCardReady] = useState(!materialize)
  // Versión en la que el título terminó de disolverse; una actualización durante la salida la cancela.
  const [hiddenAt, setHiddenAt] = useState<number | null>(null)
  // Si se cierra antes de mostrar su texto, no hay nada que disolver.
  const gone = toast.leaving && (hiddenAt === toast.version || !cardReady)
  const cardRef = useRef<HTMLLIElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  /** Tiempo que le queda a la versión vigente; cada actualización lo reinicia. */
  const remaining = useRef({ version: toast.version, ms: toast.duration })
  /** Desde cuándo corre el tiempo; null en pausa. */
  const corriendoDesde = useRef<number | null>(null)
  /** Desplazamiento lateral al deslizar para descartar; `activo` mientras el dedo o el puntero lo lleva. */
  const [arrastre, setArrastre] = useState({ x: 0, activo: false })
  const inicioArrastre = useRef<{ x: number; t: number; puntero: number } | null>(null)

  // Solo el de enfrente se desliza; los botones de adentro conservan su clic.
  const empezarArrastre = (event: PointerEvent<HTMLLIElement>) => {
    if (placement.index !== 0 || toast.leaving || (event.target as HTMLElement).closest("button")) return
    inicioArrastre.current = { x: event.clientX, t: event.timeStamp, puntero: event.pointerId }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const moverArrastre = (event: PointerEvent<HTMLLIElement>) => {
    const inicio = inicioArrastre.current
    if (inicio?.puntero === event.pointerId) setArrastre({ x: event.clientX - inicio.x, activo: true })
  }
  const soltarArrastre = (event: PointerEvent<HTMLLIElement>) => {
    const inicio = inicioArrastre.current
    if (inicio?.puntero !== event.pointerId) return
    inicioArrastre.current = null
    const dx = event.clientX - inicio.x
    const velocidad = Math.abs(dx) / Math.max(1, event.timeStamp - inicio.t)
    if (Math.abs(dx) > DESCARTE_PX || (velocidad > DESCARTE_VELOCIDAD && Math.abs(dx) > DESCARTE_MIN_PX)) {
      // Sale por el lado al que se lanzó, con el resorte, mientras su texto se disuelve.
      setArrastre({ x: Math.sign(dx) * window.innerWidth, activo: false })
      closeToast(toast.id)
    } else {
      setArrastre({ x: 0, activo: false })
    }
  }

  useEffect(() => {
    const frame = requestAnimationFrame(() => setMounted(true))
    return () => cancelAnimationFrame(frame)
  }, [])

  // Antes del primer cuadro: la tarjeta no se asoma completa antes de tramarse.
  useLayoutEffect(() => {
    const card = cardRef.current
    if (!materialize || cardReady || !card) return
    return tramar(card, 1, MATERIALIZE_MS, () => setCardReady(true))
  }, [materialize, cardReady])

  useEffect(() => {
    const el = contentRef.current
    if (!el) return
    const observer = new ResizeObserver(() => onHeight(toast.id, el.offsetHeight))
    observer.observe(el)
    return () => observer.disconnect()
  }, [toast.id, onHeight])

  useEffect(() => {
    const { version, duration } = toast
    if (remaining.current.version !== version) remaining.current = { version, ms: duration }
    if (paused || toast.leaving || !Number.isFinite(duration)) return
    const inicio = Date.now()
    corriendoDesde.current = inicio
    const timer = setTimeout(() => closeToast(toast.id), remaining.current.ms)
    return () => {
      clearTimeout(timer)
      corriendoDesde.current = null
      if (remaining.current.version === version) remaining.current.ms -= Date.now() - inicio
    }
  }, [paused, toast])

  const restante = useCallback(() => {
    if (remaining.current.version !== toast.version) return 1
    const transcurrido = corriendoDesde.current === null ? 0 : Date.now() - corriendoDesde.current
    return Math.max(0, (remaining.current.ms - transcurrido) / toast.duration)
  }, [toast.version, toast.duration])

  // Salida: con materialize la tarjeta se trama hacia afuera; si no, se desvanece.
  useEffect(() => {
    const card = cardRef.current
    if (!gone) return
    if (materialize && card) return tramar(card, 0, EXIT_MS, () => removeToast(toast.id))
    const timer = setTimeout(() => removeToast(toast.id), reducedMotion ? 0 : EXIT_MS)
    return () => clearTimeout(timer)
  }, [gone, materialize, reducedMotion, toast.id])

  // Con materialize la tarjeta entra y sale por tramado; si no, por transparencia.
  const visible = placement.index < 3 && (materialize || (mounted && !gone))
  const textVisible = cardReady && !toast.leaving
  // Solo en desarrollo: un título que no cabe en una línea o una descripción de más de dos se
  // recortarían; se avisa para acortar el texto donde se llama a notify.
  useEffect(() => {
    if (process.env.NODE_ENV === "production" || !textVisible) return
    const el = contentRef.current
    const titulo = el?.querySelector<HTMLElement>(".toast-titulo")
    const descripcion = el?.querySelector<HTMLElement>(".toast-descripcion")
    if (titulo && titulo.scrollWidth > titulo.clientWidth) console.warn(`Toast: el título no cabe en una línea: "${toast.title}"`)
    if (descripcion && descripcion.scrollHeight > descripcion.clientHeight + 1) console.warn(`Toast: la descripción pasa de dos líneas: "${toast.description}"`)
  }, [textVisible, toast.title, toast.description])

  const inlineAction = Boolean(toast.action && !toast.description)
  const actionButton = toast.action ? (
    <Button
      type="button"
      variant="outline"
      size="xs"
      className={cn(inlineAction ? "shrink-0" : "mt-2")}
      onClick={() => { toast.action?.onClick(); if (toast.action?.closeOnClick !== false) closeToast(toast.id) }}
    >
      {toast.action.label}
    </Button>
  ) : null
  const style: CSSProperties = {
    zIndex: 10 - placement.index,
    height: placement.height,
    // Al deslizarlo se va apagando, para que se lea que soltarlo lo descarta.
    opacity: visible ? Math.max(0.3, 1 - Math.abs(arrastre.x) / (DESCARTE_PX * 3)) : 0,
    transform: materialize || mounted
      ? `translate(${arrastre.x}px, ${placement.y}px) scale(${placement.scale})`
      : `translateY(${anchor === "bottom" ? "50%" : "-50%"}) scale(0.96)`,
    transition: reducedMotion ? "none" : undefined,
  }

  return (
    <li
      ref={cardRef}
      role={toast.kind === "error" ? "alert" : "status"}
      aria-atomic="true"
      style={style}
      data-arrastre={arrastre.activo || undefined}
      onPointerDown={empezarArrastre}
      onPointerMove={moverArrastre}
      onPointerUp={soltarArrastre}
      onPointerCancel={soltarArrastre}
      className={cn(
        "group pointer-events-auto absolute inset-x-0 top-0 box-content origin-bottom overflow-hidden rounded-(--notice-radius) border bg-card text-card-foreground shadow-(--floating-shadow)",
        // Movimiento en .toast-card (globals.css): resorte espacial; touch-pan-y deja el gesto lateral al toast.
        "toast-card touch-pan-y",
        // En celular a lo ancho bajo el header; en escritorio anclado abajo a la derecha dentro de la bandeja.
        "sm:mx-auto sm:w-max sm:max-w-(--notice-width) md:inset-x-auto md:top-auto md:right-0 md:bottom-0 md:mx-0 md:origin-top",
        // Puente entre toasts separados: hacia abajo en móvil y hacia arriba en escritorio.
        "after:absolute after:inset-x-0 after:top-full after:h-2 md:after:top-auto md:after:bottom-full",
        !visible && "pointer-events-none",
      )}
    >
      <div
        ref={contentRef}
        className={cn(
          "flex gap-3 px-4 py-3 transition-opacity duration-(--motion-fast-duration)",
          inlineAction && "items-center pr-10",
          placement.covered && "opacity-0",
        )}
      >
        {/* Alto de una línea del título: la marca queda centrada en la primera línea. */}
        <span className="flex h-[1lh] items-center text-label-sm">
          <ToastMark toneClass={toneClass} loading={toast.kind === "loading"} reducedMotion={reducedMotion} />
        </span>
        {/* Título en una línea y descripción en dos como máximo: el texto se escribe para caber
            (24rem en escritorio, ~248px en un celular de 360px). En desarrollo, avisa si no cabe. */}
        <div className={cn("flex min-w-0 flex-1 flex-col items-start", !inlineAction && "pr-6")}>
          <DitherText
            text={toast.title}
            visible={textVisible}
            reducedMotion={reducedMotion}
            toneClass={toneClass}
            className="text-label-sm text-foreground"
            textClassName="toast-titulo truncate"
            onHidden={() => setHiddenAt(toast.version)}
          />
          {/* Solo el título lleva el efecto; la descripción aparece suave cuando el título ya se ve. */}
          {toast.description && textVisible && (
            <p key={toast.description} className="toast-descripcion toast-text-enter mt-0.5 line-clamp-2 text-body-sm text-muted-foreground [overflow-wrap:anywhere]">
              {toast.description}
            </p>
          )}
          {!inlineAction && actionButton}
        </div>
        {inlineAction && actionButton}
      </div>
      {/* La X aparece al pasar el puntero o con el teclado; en pantallas táctiles siempre se ve. */}
      <Button
        type="button"
        variant="ghost"
        size="xs"
        aria-label="Cerrar notificación"
        onClick={() => closeToast(toast.id)}
        className={cn(
          "absolute right-2 size-7 px-0 text-muted-foreground opacity-0 transition-opacity",
          inlineAction ? "top-1/2 -translate-y-1/2" : "top-2",
          "group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100",
          placement.covered && "invisible",
        )}
      >
        <X aria-hidden="true" />
      </Button>
      {/* Solo con `timer`: sin tiempo (se queda hasta cerrarse) o con movimiento reducido, no hay barra. */}
      {effect === "timer" && Number.isFinite(toast.duration) && !reducedMotion && !toast.leaving && (
        <DitherTimer key={toast.version} restante={restante} running={!paused} toneClass={toneClass} />
      )}
    </li>
  )
}
