"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import type { FrogMascotState } from "@/components/ui/ai-agent-mascot"
import type { AdjuntoImagenAsistente, MensajeAsistente, WidgetsAsistente } from "@/lib/asistente/conocimiento"
import { analizarFlujo } from "@/lib/asistente/flujo"
import { contextoPantalla } from "@/lib/asistente/contexto-pantalla"
import {
  abrirConversacion, conversacionActiva, eliminarConversacion, guardarHistorial, leerHistorial, listarConversaciones,
  nuevaConversacion, nuevoIdMensaje,
} from "@/lib/asistente/historial"

/** Mensajes previos que viajan con cada pregunta (el servidor recorta igual). */
const CONTEXTO_MENSAJES = 14
/** Frases cortas y sin detalles técnicos; el servidor manda las suyas con el mismo tono. */
const AVISOS = {
  sinRespuesta: "No pude responder ahora.",
  sinInternet: "Sin conexión. Revisa tu internet.",
  vacia: "No tuve una respuesta. Prueba a preguntarlo de otra forma.",
  lento: "No alcancé a terminar la respuesta.",
} as const

/** Sin ningún dato del servidor en este tiempo, se corta la espera y se ofrece reintentar. */
const SIN_DATOS_MS = 90_000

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

  // Lista de conversaciones guardadas y cuál está abierta: se vuelve a leer del navegador solo al
  // guardar, abrir, eliminar o empezar otra (no en cada fragmento de una respuesta).
  const [lista, setLista] = useState<{ userId: string | undefined; conversaciones: ReturnType<typeof listarConversaciones>; activa: string | null }>(
    () => ({ userId, conversaciones: listarConversaciones(userId), activa: conversacionActiva(userId) }),
  )
  const refrescarLista = useCallback(() => {
    setLista({ userId, conversaciones: listarConversaciones(userId), activa: conversacionActiva(userId) })
  }, [userId])
  if (lista.userId !== userId) refrescarLista()

  const actualizarMensajes = useCallback(
    (updater: (prev: MensajeAsistente[]) => MensajeAsistente[], persistir = true) => {
      if (!userId) return
      setChatState(prev => {
        const next = updater(prev?.userId === userId ? prev.items : leerHistorial(userId))
        if (persistir) guardarHistorial(userId, next)
        return { userId, items: next }
      })
      if (persistir) queueMicrotask(refrescarLista)
    },
    [refrescarLista, userId],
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

  /** Nueva consulta: la actual queda en la lista de conversaciones y se empieza otra vacía. */
  const reiniciar = useCallback(() => {
    detener()
    limpiarCelebracion()
    if (userId) {
      nuevaConversacion(userId)
      setChatState({ userId, items: [] })
      refrescarLista()
    }
    setError(null)
  }, [detener, refrescarLista, userId])

  /** Cambia a otra conversación guardada. */
  const abrir = useCallback((id: string) => {
    if (!userId) return
    detener()
    limpiarCelebracion()
    abrirConversacion(userId, id)
    setChatState({ userId, items: leerHistorial(userId) })
    refrescarLista()
    setError(null)
  }, [detener, refrescarLista, userId])

  const eliminar = useCallback((id: string) => {
    if (!userId) return
    const eraActiva = conversacionActiva(userId) === id
    eliminarConversacion(userId, id)
    // Rehace la lista; si era la abierta, queda una nueva vacía.
    setChatState(prev => ({ userId, items: eraActiva ? [] : prev?.userId === userId ? prev.items : leerHistorial(userId) }))
    refrescarLista()
  }, [refrescarLista, userId])



  /** Pide la respuesta a la última pregunta de `history` y la pinta en vivo. */
  const responder = useCallback(async (history: MensajeAsistente[], imagen?: AdjuntoImagenAsistente) => {
    if (busy || !userId || history[history.length - 1]?.role !== "user") return

    limpiarCelebracion()
    setError(null)

    const assistantId = nuevoIdMensaje()
    actualizarMensajes(() => [...history, { id: assistantId, role: "assistant", content: "" }], false)
    setMascotState("thinking")

    const quitarRespuesta = () => actualizarMensajes(prev => prev.filter(item => item.id !== assistantId))
    const controller = new AbortController()
    abortRef.current = controller
    // Vigía: cada dato que llega lo reinicia; si se cumple, la espera se corta como "tardó demasiado".
    let porTiempo = false
    let vigia = 0
    const vigilar = () => {
      window.clearTimeout(vigia)
      vigia = window.setTimeout(() => { porTiempo = true; controller.abort() }, SIN_DATOS_MS)
    }
    vigilar()

    try {
      const response = await fetch("/api/asistente", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pathname,
          // Lo que tiene abierto (mes, área, candidato…): el asistente entiende "este" o "aquí".
          pantalla: contextoPantalla(),
          ...(imagen ? { imagen: { data: imagen.data, mimeType: imagen.mimeType } } : {}),
          messages: history.slice(-CONTEXTO_MENSAJES).map(({ role, content }) => ({ role, content })),
        }),
        signal: controller.signal,
      })

      if (!response.ok || !response.body) {
        let mensajeError: string = AVISOS.sinRespuesta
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
        vigilar()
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

      const { text: rawFinalText, steps: finalSteps, widgetsRaw, error: streamError, statusCode } = analizarFlujo(rawBuffer)
      if (streamError && !rawFinalText.trim()) {
        quitarRespuesta()
        setError(streamError)
        setMascotState(statusCode === 429 ? "limit" : "idle")
        return
      }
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
        setError(AVISOS.vacia)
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
      if ((cause as { name?: string })?.name === "AbortError" && porTiempo) {
        // Lo que alcanzó a llegar se conserva; si no llegó nada, la pregunta queda para reintentar.
        actualizarMensajes(prev => prev.flatMap(item =>
          item.id !== assistantId ? [item] : item.content ? [item] : []))
        setError(AVISOS.lento)
        setMascotState("idle")
        return
      }
      if ((cause as { name?: string })?.name === "AbortError") {
        actualizarMensajes(prev => prev.map(item =>
          item.id === assistantId && !item.content ? { ...item, content: "Respuesta detenida.", stopped: true } : item,
        ))
        setMascotState("idle")
        return
      }
      quitarRespuesta()
      setError(navigator.onLine === false ? AVISOS.sinInternet : AVISOS.sinRespuesta)
      setMascotState("idle")
    } finally {
      window.clearTimeout(vigia)
      if (abortRef.current === controller) abortRef.current = null
    }
  }, [actualizarMensajes, busy, celebrar, onAutoNavigate, pathname, userId])

  const enviar = useCallback((rawText: string, imagen?: AdjuntoImagenAsistente) => {
    const text = rawText.trim() || (imagen ? "Analiza esta imagen y dime qué datos ves." : "")
    if (!text) return
    const msg: MensajeAsistente = {
      id: nuevoIdMensaje(),
      role: "user",
      content: text,
      ...(imagen ? { imagen: { preview: imagen.preview, nombre: imagen.nombre } } : {}),
    }
    void responder([...messages, msg], imagen)
  }, [messages, responder])

  /** Hasta la última pregunta, sin las respuestas que le siguen (detenidas o con error). */
  const hastaUltimaPregunta = useCallback(() => {
    let fin = messages.length
    while (fin > 0 && messages[fin - 1].role !== "user") fin--
    return messages.slice(0, fin)
  }, [messages])

  /** Vuelve a preguntar lo mismo: tras un error o para obtener otra respuesta. */
  const regenerar = useCallback(() => {
    const base = hastaUltimaPregunta()
    if (base.length) void responder(base)
  }, [hastaUltimaPregunta, responder])

  /** Cambia una pregunta y descarta lo que venía después de ella. */
  const editar = useCallback((id: string, texto: string) => {
    const indice = messages.findIndex(m => m.id === id && m.role === "user")
    if (indice < 0 || !texto.trim()) return
    void responder([...messages.slice(0, indice), { id: nuevoIdMensaje(), role: "user", content: texto.trim() }])
  }, [messages, responder])

  /** Hay una pregunta sin respuesta: el error ofrece reintentar. */
  const puedeReintentar = Boolean(error) && messages[messages.length - 1]?.role === "user"

  return {
    messages, mascotState, busy, error, puedeReintentar, enviar, regenerar, editar, detener, reiniciar,
    conversaciones: lista.conversaciones, activa: lista.activa, abrir, eliminar,
  }
}
