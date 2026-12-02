"use client"

import { useCallback, useEffect, useRef, useState } from "react"

export type AutosaveStatus = "idle" | "pending" | "saving" | "saved" | "error"

/** Un solo estado para varios autoguardados en la misma vista: el error manda, luego lo que se guarda. */
export function combineAutosaveStatus(...statuses: AutosaveStatus[]): AutosaveStatus {
  if (statuses.includes("error")) return "error"
  if (statuses.includes("saving")) return "saving"
  if (statuses.includes("pending")) return "pending"
  if (statuses.includes("saved")) return "saved"
  return "idle"
}

/**
 * Guarda solo tras una pausa: cada cambio reinicia la espera y se guarda el último valor.
 * Nunca hay dos guardados a la vez; un cambio que llega mientras se guarda espera su turno.
 * `flush` guarda de inmediato lo pendiente (p. ej. al cerrar el modal).
 */
export function useAutosave<T>(save: (value: T) => Promise<boolean>, delay = 800) {
  const [status, setStatus] = useState<AutosaveStatus>("idle")
  const saveRef = useRef(save)
  const pending = useRef<{ value: T } | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const running = useRef<Promise<void> | null>(null)
  const generation = useRef(0)

  useEffect(() => { saveRef.current = save })
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const flush = useCallback(async () => {
    window.clearTimeout(timer.current)
    const gen = generation.current
    if (running.current) await running.current
    const next = pending.current
    if (!next) return
    pending.current = null
    if (gen === generation.current) setStatus("saving")
    const task = (async () => {
      const ok = await saveRef.current(next.value).catch(() => false)
      if (gen === generation.current) setStatus(pending.current ? "pending" : ok ? "saved" : "error")
    })()
    running.current = task
    await task
    running.current = null
  }, [])

  const schedule = useCallback((value: T) => {
    pending.current = { value }
    setStatus("pending")
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void flush(), delay)
  }, [delay, flush])

  /** Descarta lo pendiente y vuelve al estado inicial. */
  const reset = useCallback(() => {
    generation.current += 1
    window.clearTimeout(timer.current)
    pending.current = null
    setStatus("idle")
  }, [])

  return { status, schedule, flush, reset }
}
