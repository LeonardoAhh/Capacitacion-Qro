"use client"

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react"

export interface Point {
  x: number
  y: number
}

const EDGE_MARGIN = 16
const DRAG_THRESHOLD = 6

function clampToViewport(point: Point, width: number, height: number): Point {
  const maxX = Math.max(EDGE_MARGIN, window.innerWidth - width - EDGE_MARGIN)
  const maxY = Math.max(EDGE_MARGIN, window.innerHeight - height - EDGE_MARGIN)
  return {
    x: Math.min(Math.max(EDGE_MARGIN, point.x), maxX),
    y: Math.min(Math.max(EDGE_MARGIN, point.y), maxY),
  }
}

function readStored(storageKey: string): Point | null {
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<Point>
    if (typeof parsed.x === "number" && typeof parsed.y === "number" && Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
      return { x: parsed.x, y: parsed.y }
    }
  } catch {
    // Sin almacenamiento disponible.
  }
  return null
}

function writeStored(storageKey: string, point: Point) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(point))
  } catch {
    // Sin almacenamiento disponible.
  }
}

/**
 * Permite arrastrar un elemento `fixed` dentro del viewport con ratón o tacto,
 * distinguiendo un clic corto de un arrastre y guardando su última posición.
 */
export function useDraggablePosition({
  ref,
  storageKey,
  enabled = true,
  fallbackSize,
}: {
  ref: RefObject<HTMLElement | null>
  storageKey: string
  enabled?: boolean
  fallbackSize: { width: number; height: number }
}) {
  const [position, setPosition] = useState<Point | null>(null)
  const [dragging, setDragging] = useState(false)
  const movedRef = useRef(false)
  const dragOriginRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    elemX: number
    elemY: number
    width: number
    height: number
  } | null>(null)

  // Lee posición guardada al montar y la ajusta si cambia el tamaño de pantalla.
  useEffect(() => {
    if (!enabled) return
    const sync = () => {
      const box = ref.current?.getBoundingClientRect()
      const width = box?.width || fallbackSize.width
      const height = box?.height || fallbackSize.height
      setPosition(prev => {
        const base = prev ?? readStored(storageKey)
        if (!base) return null
        return clampToViewport(base, width, height)
      })
    }
    sync()
    window.addEventListener("resize", sync)
    return () => window.removeEventListener("resize", sync)
  }, [enabled, fallbackSize.height, fallbackSize.width, ref, storageKey])

  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    if (!enabled || event.button !== 0) return
    const target = event.target as HTMLElement | null
    if (target?.closest("[data-no-drag]")) return

    const el = ref.current
    if (!el) return
    const box = el.getBoundingClientRect()
    movedRef.current = false
    dragOriginRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      elemX: box.left,
      elemY: box.top,
      width: box.width,
      height: box.height,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }, [enabled, ref])

  const onPointerMove = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const origin = dragOriginRef.current
    if (!origin || origin.pointerId !== event.pointerId) return
    const dx = event.clientX - origin.startX
    const dy = event.clientY - origin.startY
    if (!movedRef.current && Math.hypot(dx, dy) < DRAG_THRESHOLD) return

    if (!movedRef.current) {
      movedRef.current = true
      setDragging(true)
    }
    const next = clampToViewport(
      { x: origin.elemX + dx, y: origin.elemY + dy },
      origin.width,
      origin.height,
    )
    setPosition(next)
  }, [])

  const finishDrag = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const origin = dragOriginRef.current
    if (!origin || origin.pointerId !== event.pointerId) return
    dragOriginRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    if (movedRef.current) {
      setDragging(false)
      setPosition(current => {
        if (current) writeStored(storageKey, current)
        return current
      })
    }
  }, [storageKey])

  const consumeMoved = useCallback(() => {
    if (!movedRef.current) return false
    movedRef.current = false
    return true
  }, [])

  return {
    position,
    dragging,
    consumeMoved,
    dragHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finishDrag,
      onPointerCancel: finishDrag,
    },
  }
}
