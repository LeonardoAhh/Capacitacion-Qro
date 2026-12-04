"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import type { FrogMascotState } from "@/components/ui/ai-agent-mascot"
import type { MensajeAsistente, WidgetsAsistente } from "@/lib/asistente/conocimiento"
import { analizarFlujo } from "@/lib/asistente/flujo"
import { guardarHistorial, leerHistorial, nuevoIdMensaje } from "@/lib/asistente/historial"

/** Mensajes previos que viajan con cada pregunta (el servidor recorta igual). */
const CONTEXTO_MENSAJES = 14
/** Cuánto dura la rana en "listo" después de responder. */
const CELEBRACION_MS = 3600

/**
 * Conversación con el asistente: historial local por usuario, envío con respuesta en streaming,
 * detener y empezar de nuevo. El estado de la rana acompaña cada paso.
 */
export function useConversacion({ userId, pathname, onAutoNavigate }: {
  userId: string | undefined
  pathname: string
  onAutoNavigate: (href: string) => void
}) {
  const [chatState, setChatState] = useState<{ userId: string; items: MensajeAsistente[] } | null>(null)
  const [mascotState, setMascotState] = useState<FrogMascotState>("idle")
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const doneTimerRef = useRef<number | null>(null)

  const messages = useMemo(() => {
    if (!userId) return []
    if (chatState?.userId === userId) return chatState.items
    return leerHistorial(userId)
  }, [chatState, userId])

  const actualizarMensajes = useCallback(
    (updater: (prev: MensajeAsistente[]) => MensajeAsistente[], persistir = true) => {
      if (!userId) return
      setChatState(prev => {
        const next = updater(prev?.userId === userId ? prev.items : leerHistorial(userId))
        if (persistir) guardarHistorial(userId, next)
        return { userId, items: next }
      })
    },
    [userId],
  )

  const limpiarCelebracion = () => {
    if (doneTimerRef.current === null) return
    window.clearTimeout(doneTimerRef.current)
    doneTimerRef.current = null
  }

  /** La rana se pone en "listo" y vuelve a reposo sola. */
  const celebrar = useCallback((ms = CELEBRACION_MS) => {
    limpiarCelebracion()
    setMascotState("done")
    doneTimerRef.current = window.setTimeout(() => {
      setMascotState(current => (current === "done" ? "idle" : current))
    }, ms)
  }, [])

  useEffect(() => () => {
    abortRef.current?.abort()
    limpiarCelebracion()
  }, [])

  const busy = mascotState === "thinking" || mascotState === "working"

  const detener = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    setMascotState("idle")
  }, [])

  const reiniciar = useCallback(() => {
    detener()
    limpiarCelebracion()
    if (userId) {
      guardarHistorial(userId, [])
      setChatState({ userId, items: [] })
    }
    setError(null)
  }, [detener, userId])

  const enviar = useCallback(async (rawText: string) => {
    const text = rawText.trim()
    if (!text || busy || !userId) return

    limpiarCelebracion()
    setError(null)

    const userMsg: MensajeAsistente = { id: nuevoIdMensaje(), role: "user", content: text }
    const assistantId = nuevoIdMensaje()
    const history = [...messages, userMsg]
    actualizarMensajes(() => [...history, { id: assistantId, role: "assistant", content: "" }], false)
    setMascotState("thinking")

    const quitarRespuesta = () => actualizarMensajes(prev => prev.filter(item => item.id !== assistantId))
    const controller = new AbortController()
    abortRef.current = controller

    try {
      const response = await fetch("/api/asistente", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pathname,
          messages: history.slice(-CONTEXTO_MENSAJES).map(({ role, content }) => ({ role, content })),
        }),
        signal: controller.signal,
      })

      if (!response.ok || !response.body) {
        let mensajeError = "No se pudo consultar al asistente."
        try {
          const data = (await response.json()) as { error?: string }
          if (data.error) mensajeError = data.error
        } catch {
          // Sin cuerpo JSON: queda el mensaje general.
        }
        quitarRespuesta()
        setError(mensajeError)
        setMascotState(response.status === 429 ? "limit" : "idle")
        return
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let receivedAny = false
      let rawBuffer = ""
      const startedAt = Date.now()

      while (true) {
        const { done, value } = await reader.read()
        if (done) {
          rawBuffer += decoder.decode()
          break
        }
        const chunk = decoder.decode(value, { stream: true })
        if (!chunk) continue
        rawBuffer += chunk
        const { text: visibleText, steps } = analizarFlujo(rawBuffer)
        if (!receivedAny && visibleText.length > 0) {
          receivedAny = true
          setMascotState("working")
        }
        actualizarMensajes(
          prev => prev.map(item =>
            item.id === assistantId ? { ...item, content: visibleText, ...(steps.length ? { steps } : {}) } : item,
          ),
          false,
        )
      }

      const { text: rawFinalText, steps: finalSteps, widgetsRaw } = analizarFlujo(rawBuffer)
      const finalText = rawFinalText.trim()
      const elapsedSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000))
      let widgets: WidgetsAsistente | undefined
      if (widgetsRaw) {
        try {
          widgets = JSON.parse(widgetsRaw) as WidgetsAsistente
        } catch {
          widgets = undefined
        }
      }

      if (!finalText && !widgets) {
        quitarRespuesta()
        setError("El asistente no devolvió contenido. Intenta reformular tu pregunta.")
        setMascotState("idle")
        return
      }

      actualizarMensajes(prev => prev.map(item =>
        item.id === assistantId
          ? {
              ...item,
              content: finalText || "Listo.",
              ...(finalSteps.length ? { steps: finalSteps, elapsedSec } : {}),
              ...(widgets ? { widgets } : {}),
            }
          : item,
      ))

      if (widgets?.autoNavigate) onAutoNavigate(widgets.autoNavigate)
      celebrar()
    } catch (cause) {
      if ((cause as { name?: string })?.name === "AbortError") {
        actualizarMensajes(prev => prev.map(item =>
          item.id === assistantId && !item.content ? { ...item, content: "Respuesta detenida.", stopped: true } : item,
        ))
        setMascotState("idle")
        return
      }
      quitarRespuesta()
      setError("Error de conexión al consultar al asistente.")
      setMascotState("idle")
    } finally {
      if (abortRef.current === controller) abortRef.current = null
    }
  }, [actualizarMensajes, busy, celebrar, messages, onAutoNavigate, pathname, userId])

  return { messages, mascotState, busy, error, enviar, detener, reiniciar, celebrar }
}
