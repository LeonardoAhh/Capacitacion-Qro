"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { Check, BadgeAlert } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
  folioExamen,
  formatFechaExamen,
  obtenerExamenHistorial,
  obtenerExamenHistorialCache,
  type ExamenHistorial,
} from "@/lib/hooks/useHistorialExamenes"
import type { PreguntaExamen } from "@/lib/hooks/useExamenes"
import { EXAMENES_HISTORIAL_HREF } from "@/components/content/examenes-tabs"
import { cn } from "@/lib/utils"
import { SECTION_TITLE } from "@/components/ui/section-title"

type Estado =
  | { status: "loading" }
  | { status: "missing"; message: string; retryable?: boolean }
  | { status: "ready"; examen: ExamenHistorial }

const OPCIONES = ["a", "b", "c"] as const

function Dato({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-body-sm text-muted-foreground">{label}</dt>
      <dd className="whitespace-nowrap text-label-sm text-foreground">{value}</dd>
    </div>
  )
}

function HojaSkeleton() {
  return (
    <div role="status" aria-label="Cargando hoja de respuestas" className="grid gap-4">
      <Card className="flex flex-col gap-3 p-(--card-padding) lg:flex-row lg:items-center lg:justify-between lg:gap-6">
        <div className="grid gap-1.5">
          <Skeleton className="h-6 w-64 max-w-full" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          {["w-8", "w-8", "w-32", "w-8"].map((width, index) => (
            <div key={index} className="grid gap-1">
              <Skeleton className="h-3.5 w-20" />
              <Skeleton className={cn("h-4", width)} />
            </div>
          ))}
        </div>
      </Card>

      <div aria-hidden="true" className="grid gap-3">
        <div className="flex items-center justify-between gap-3">
          <span className={SECTION_TITLE}>Hoja de respuestas</span>
          <Skeleton className="h-6 w-32 rounded-md" />
        </div>
        <div className="grid gap-3 xl:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <Card key={index} className="grid gap-3 p-(--card-padding)">
              <Skeleton className="h-4 w-4/5" />
              <div className="grid gap-2">
                {OPCIONES.map(opcion => (
                  <div key={opcion} className="flex items-center gap-3 rounded-md border border-border px-3 py-2">
                    <Skeleton className="size-6 shrink-0 rounded-md" />
                    <Skeleton className="h-4 w-3/4" />
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  )
}

/**
 * Una pregunta con sus tres opciones (la correcta en verde con ✓) o, si es abierta, la respuesta
 * esperada como guía para calificar. Exámenes guardados antes de las abiertas no traen `tipo`.
 */
function Pregunta({ pregunta, numero }: { pregunta: PreguntaExamen; numero: number }) {
  return (
    <Card asChild className="grid gap-3 p-(--card-padding)"><li>
      <p className="text-label-sm text-foreground">
        <span className="mr-1.5 text-muted-foreground">{numero}.</span>{pregunta.pregunta}
      </p>
      {pregunta.tipo === "abierta" ? (
        <div className="grid gap-1 rounded-md border border-success px-3 py-2">
          <span className="flex items-center gap-1 text-body-sm font-medium text-success">
            <Check className="size-4" aria-hidden="true" />Respuesta esperada
          </span>
          <p className="whitespace-pre-line text-body-md text-foreground">{pregunta.respuesta_esperada}</p>
        </div>
      ) : (
      <ul className="grid gap-2" aria-label={`Opciones de la pregunta ${numero}`}>
        {OPCIONES.map(opcion => {
          const correcta = pregunta.respuesta_correcta === opcion
          return (
            <li key={opcion} className={cn("flex items-start gap-3 rounded-md border px-3 py-2 text-body-md",
              correcta ? "border-success bg-card text-foreground" : "border-border text-muted-foreground")}>
              <span className={cn("grid size-6 shrink-0 place-items-center rounded-md border text-label-sm uppercase",
                correcta ? "border-success bg-success text-success-foreground" : "border-border")}>
                {opcion}
              </span>
              <span className="min-w-0 flex-1 pt-0.5">{pregunta[`opcion_${opcion}`]}</span>
              {correcta && (
                <span className="flex shrink-0 items-center gap-1 pt-0.5 text-body-sm font-medium text-success">
                  <Check className="size-4" aria-hidden="true" />Correcta
                </span>
              )}
            </li>
          )
        })}
      </ul>
      )}
    </li></Card>
  )
}

/** Hoja de respuestas de un examen generado: datos del examen y cada pregunta con su respuesta correcta. */
export function ExamenHojaRespuestasPage({ id }: { id: string }) {
  const [estado, setEstado] = useState<Estado>(() => {
    const cached = obtenerExamenHistorialCache(id)
    return cached ? { status: "ready", examen: cached } : { status: "loading" }
  })

  const cargar = useCallback(async (force = false) => {
    if (force) setEstado({ status: "loading" })
    const examen = await obtenerExamenHistorial(id, force)
    setEstado(examen ? { status: "ready", examen } : { status: "missing", message: "No se encontró el examen." })
  }, [id])

  // Con otro examen, el estado vuelve a partir de su caché (durante el render, sin efecto).
  const [estadoPara, setEstadoPara] = useState(id)
  if (estadoPara !== id) {
    setEstadoPara(id)
    const cached = obtenerExamenHistorialCache(id)
    setEstado(cached ? { status: "ready", examen: cached } : { status: "loading" })
  }

  useEffect(() => {
    let active = true
    if (obtenerExamenHistorialCache(id)) return
    obtenerExamenHistorial(id)
      .then(examen => {
        if (active) setEstado(examen ? { status: "ready", examen } : { status: "missing", message: "No se encontró el examen." })
      })
      .catch(() => {
        if (active) setEstado({ status: "missing", message: "No se pudo cargar el examen.", retryable: true })
      })
    return () => { active = false }
  }, [id])

  if (estado.status === "loading") return <HojaSkeleton />

  if (estado.status === "missing") {
    return (
      <Alert variant="destructive" className="grid gap-3">
        <BadgeAlert className="size-4" aria-hidden="true" />
        <AlertDescription>{estado.message}</AlertDescription>
        <div className="flex flex-wrap items-center gap-2">
          {estado.retryable && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                void cargar(true).catch(() => {
                  setEstado({ status: "missing", message: "No se pudo cargar el examen.", retryable: true })
                })
              }}
            >
              Reintentar
            </Button>
          )}
          <Button asChild variant="outline" size="sm"><Link href={EXAMENES_HISTORIAL_HREF}>Volver al historial</Link></Button>
        </div>
      </Alert>
    )
  }

  const { examen } = estado
  const meta = [
    examen.empleado?.numero ? `#${examen.empleado.numero}` : null,
    nombrePropio(examen.departamento),
    `Folio ${folioExamen(examen)}`,
  ].filter(Boolean).join(" · ")

  return (
    <div className="grid gap-4">
      <Card asChild className="flex flex-col gap-3 p-(--card-padding) lg:flex-row lg:items-center lg:justify-between lg:gap-6">
        <header aria-label="Datos del examen">
          <div className="min-w-0">
            <h2 className="truncate text-heading-md text-foreground">{nombrePropio(examen.empleado?.nombre) ?? "Empleado desconocido"}</h2>
            <p className="truncate text-body-sm text-muted-foreground">{meta}</p>
          </div>
          <dl className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-2 border-t border-border pt-3 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
            <Dato label="Categoría actual" value={examen.categoria_actual || "-"} />
            <Dato label="Categoría destino" value={examen.categoria_destino || "-"} />
            <Dato label="Fecha" value={formatFechaExamen(examen.created_at)} />
            <Dato label="Preguntas" value={String(examen.preguntas.length)} />
          </dl>
        </header>
      </Card>

      <section aria-labelledby="hoja-preguntas" className="grid gap-3">
        <div className="flex items-center justify-between gap-3">
          <h3 id="hoja-preguntas" className={SECTION_TITLE}>Hoja de respuestas</h3>
          <Badge variant="success" size="sm" icon={Check}>
            Respuesta correcta
          </Badge>
        </div>
        <ol className="grid gap-3 xl:grid-cols-2">
          {examen.preguntas.map((pregunta, index) => (
            <Pregunta key={pregunta.id} pregunta={pregunta} numero={index + 1} />
          ))}
        </ol>
      </section>
    </div>
  )
}
