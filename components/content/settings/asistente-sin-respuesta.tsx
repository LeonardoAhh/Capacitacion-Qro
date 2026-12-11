"use client"

import { useEffect, useState } from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { formatoVersion } from "@/lib/version-app"
import { getRouteLabel } from "@/lib/navigation"
import { supabase } from "@/lib/supabase/client"
import { SettingsGroup } from "./SettingsPrimitives"

interface SinRespuesta {
  id: string
  creado_en: string
  pregunta: string
  pantalla: string
  motivo: "sin_tema" | "herramienta_fallo" | "sin_respuesta"
  detalle: string | null
}

const MOTIVO: Record<SinRespuesta["motivo"], string> = {
  sin_tema: "Ninguna herramienta cubre el tema",
  herramienta_fallo: "Una consulta falló",
  sin_respuesta: "La respuesta no llegó",
}

/**
 * Las últimas preguntas que el asistente no supo contestar (asistente_sin_respuesta, 90 días):
 * la lista real de qué le falta por aprender. Solo dev las lee.
 */
export function AsistenteSinRespuesta() {
  const [filas, setFilas] = useState<SinRespuesta[] | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let vigente = true
    void Promise.resolve(supabase.from("asistente_sin_respuesta")
      .select("id, creado_en, pregunta, pantalla, motivo, detalle")
      .order("creado_en", { ascending: false })
      .limit(30))
      .then(({ data, error: err }) => {
        if (!vigente) return
        if (err) {
          console.error("No se pudieron leer las preguntas sin respuesta:", err)
          setError(true)
        } else setFilas((data ?? []) as SinRespuesta[])
      })
    return () => { vigente = false }
  }, [])

  return (
    <SettingsGroup title={filas ? `Asistente · preguntas sin respuesta · ${filas.length}` : "Asistente · preguntas sin respuesta"}>
      {error ? (
        <p className="py-3 text-body-sm text-muted-foreground first:pt-1 last:pb-0">No se pudieron cargar. Revisa que la migración del registro esté aplicada.</p>
      ) : !filas ? (
        <div className="space-y-2 py-3 first:pt-1 last:pb-0"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-4 w-1/2" /></div>
      ) : filas.length === 0 ? (
        <p className="py-3 text-body-sm text-muted-foreground first:pt-1 last:pb-0">Todavía no hay preguntas sin respuesta en los últimos 90 días.</p>
      ) : filas.map(fila => (
        <div key={fila.id} className="min-w-0 py-3 first:pt-1 last:pb-0">
          <p className="text-label-sm text-foreground [overflow-wrap:anywhere]">{fila.pregunta}</p>
          <p className="text-body-sm text-muted-foreground [overflow-wrap:anywhere]">
            {formatoVersion(fila.creado_en)} · {getRouteLabel(fila.pantalla) || fila.pantalla} · {MOTIVO[fila.motivo]}{fila.detalle ? ` · ${fila.detalle}` : ""}
          </p>
        </div>
      ))}
    </SettingsGroup>
  )
}
