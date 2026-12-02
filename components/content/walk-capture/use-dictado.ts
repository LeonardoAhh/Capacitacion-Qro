"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useLecturaNavegador } from "@/lib/hooks/useLecturaNavegador"

interface ReconocimientoResultado {
  readonly isFinal: boolean
  readonly 0: { readonly transcript: string }
}

interface ReconocimientoEvento {
  readonly resultIndex: number
  readonly results: ArrayLike<ReconocimientoResultado>
}

interface ReconocimientoVoz {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: ReconocimientoEvento) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}

type ConstructorReconocimiento = new () => ReconocimientoVoz

type WindowConVoz = Window & {
  SpeechRecognition?: ConstructorReconocimiento
  webkitSpeechRecognition?: ConstructorReconocimiento
}

function obtenerConstructorVoz(): ConstructorReconocimiento | null {
  if (typeof window === "undefined") return null
  const w = window as WindowConVoz
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

/**
 * Dictado por voz en español (Web Speech API nativa del navegador, sin dependencias ni servidor).
 * Si el navegador no lo soporta, `soportado` es false y la interfaz solo ofrece escritura manual.
 */
export function useDictado({ onFinal, onError }: {
  onFinal: (texto: string) => void
  onError?: (mensaje: string) => void
}) {
  const soportado = useLecturaNavegador(() => Boolean(obtenerConstructorVoz()), false)
  const [escuchando, setEscuchando] = useState(false)
  const [parcial, setParcial] = useState("")
  const instanciaRef = useRef<ReconocimientoVoz | null>(null)
  const onFinalRef = useRef(onFinal)
  const onErrorRef = useRef(onError)

  useEffect(() => {
    onFinalRef.current = onFinal
    onErrorRef.current = onError
  }, [onFinal, onError])

  useEffect(() => {
    return () => {
      instanciaRef.current?.abort()
      instanciaRef.current = null
    }
  }, [])

  const detener = useCallback(() => {
    instanciaRef.current?.stop()
  }, [])

  const iniciar = useCallback(() => {
    const Ctor = obtenerConstructorVoz()
    if (!Ctor) return
    instanciaRef.current?.abort()
    const reconocimiento = new Ctor()
    reconocimiento.lang = "es-MX"
    reconocimiento.continuous = false
    reconocimiento.interimResults = true

    let acumulado = ""
    reconocimiento.onresult = (event) => {
      let textoParcial = ""
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i]
        const fragmento = res[0]?.transcript ?? ""
        if (res.isFinal) acumulado = `${acumulado} ${fragmento}`.trim()
        else textoParcial = `${textoParcial} ${fragmento}`.trim()
      }
      setParcial(`${acumulado} ${textoParcial}`.trim())
    }
    reconocimiento.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        onErrorRef.current?.("Permite el micrófono para dictar notas.")
      } else if (event.error !== "aborted" && event.error !== "no-speech") {
        onErrorRef.current?.("No se pudo escuchar la nota.")
      }
    }
    reconocimiento.onend = () => {
      instanciaRef.current = null
      setEscuchando(false)
      const final = acumulado.trim()
      setParcial("")
      if (final) onFinalRef.current(final)
    }

    instanciaRef.current = reconocimiento
    setParcial("")
    setEscuchando(true)
    try {
      reconocimiento.start()
    } catch {
      instanciaRef.current = null
      setEscuchando(false)
    }
  }, [])

  const alternar = useCallback(() => {
    if (escuchando) detener()
    else iniciar()
  }, [escuchando, detener, iniciar])

  return { soportado, escuchando, parcial, alternar, detener }
}
