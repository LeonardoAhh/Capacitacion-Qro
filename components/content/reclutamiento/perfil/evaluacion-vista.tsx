"use client"

import { useState } from "react"
import { ArrowRight, BadgeAlert, BadgeCheck, RotateCcw } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { CompactPager } from "@/components/ui/compact-pager"
import { confirm } from "@/components/ui/confirm-dialog"
import { EmptyState } from "@/components/ui/empty-state"
import { Progress } from "@/components/ui/progress"
import { SectionTitle } from "@/components/ui/section-title"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { formatFechaTabla } from "@/lib/fechas"
import {
  ETAPAS_CORTE,
  ETIQUETA_BLOQUE,
  ETIQUETA_ETAPA,
  calcularResumenExamen,
  type EtapaCorte,
  type IluoPregunta,
  type IluoRespuesta,
} from "@/lib/reclutamiento/perfil"
import { cn } from "@/lib/utils"

type FiltroEtapa = "todas" | "30" | "60" | "90"

const LETRAS = ["A", "B", "C", "D"] as const

export function EvaluacionVista({
  preguntas,
  respuestas,
  esCoordinador,
  puedeResponder,
  mostrarClave,
  onResponder,
  onReiniciar,
}: {
  preguntas: readonly IluoPregunta[]
  respuestas: ReadonlyMap<string, IluoRespuesta>
  esCoordinador: boolean
  puedeResponder: boolean
  mostrarClave: boolean
  onResponder: (preguntaId: string, opcion: number) => Promise<void>
  onReiniciar: (preguntaIds: string[]) => Promise<void>
}) {
  const [filtro, setFiltro] = useState<FiltroEtapa>("todas")
  const [indice, setIndice] = useState(0)
  const [verResumen, setVerResumen] = useState(false)
  const [enviandoId, setEnviandoId] = useState<string | null>(null)
  const [reiniciando, setReiniciando] = useState(false)

  const activas = preguntas.filter(q => q.activo)
  const visibles = filtro === "todas"
    ? activas
    : activas.filter(q => q.etapa === (Number(filtro) as EtapaCorte))

  const resumen = calcularResumenExamen(visibles, respuestas)
  const indiceSeguro = visibles.length > 0 ? Math.min(indice, visibles.length - 1) : 0
  const actual = visibles[indiceSeguro] ?? null
  const respActual = actual ? (respuestas.get(actual.id) ?? null) : null
  const progresoRespondidas = resumen.total > 0 ? Math.round((resumen.respondidas / resumen.total) * 100) : 0

  function cambiarFiltro(siguiente: FiltroEtapa) {
    setFiltro(siguiente)
    const lista = siguiente === "todas"
      ? activas
      : activas.filter(q => q.etapa === (Number(siguiente) as EtapaCorte))
    const primeraPendiente = lista.findIndex(q => !respuestas.has(q.id))
    setIndice(primeraPendiente >= 0 ? primeraPendiente : 0)
    setVerResumen(false)
  }

  async function elegirOpcion(preguntaId: string, opcion: number) {
    setEnviandoId(preguntaId)
    try {
      await onResponder(preguntaId, opcion)
    } finally {
      setEnviandoId(null)
    }
  }

  async function pedirReinicio() {
    const ids = visibles.filter(q => respuestas.has(q.id)).map(q => q.id)
    if (ids.length === 0) return
    const ok = await confirm({
      title: "¿Reiniciar respuestas?",
      description: `Se borrarán ${ids.length} ${ids.length === 1 ? "respuesta registrada" : "respuestas registradas"} de esta vista para volver a presentar las preguntas. No se puede deshacer.`,
      confirmLabel: "Reiniciar",
      tone: "destructive",
    })
    if (!ok) return
    setReiniciando(true)
    try {
      await onReiniciar(ids)
      setIndice(0)
      setVerResumen(false)
    } finally {
      setReiniciando(false)
    }
  }

  function abrirPregunta(nuevoIndice: number) {
    setIndice(nuevoIndice)
    setVerResumen(false)
  }

  const porReforzar = visibles
    .map((q, i) => ({ pregunta: q, idx: i, resp: respuestas.get(q.id) ?? null }))
    .filter(item => item.resp && !item.resp.es_correcta)

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={filtro} onValueChange={v => cambiarFiltro(v as FiltroEtapa)}>
          <TabsList className="w-full sm:w-auto">
            <TabsTrigger value="todas" className="flex-1 sm:flex-none">Todas</TabsTrigger>
            {ETAPAS_CORTE.map(etapa => (
              <TabsTrigger key={etapa} value={String(etapa)} className="flex-1 sm:flex-none">
                {`${etapa} días`}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="flex flex-wrap items-center gap-2">
          {resumen.respondidas > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="flex-1 sm:flex-none"
              onClick={() => setVerResumen(v => !v)}
            >
              {verResumen ? "Volver a preguntas" : `Ver resumen (${resumen.porcentaje}%)`}
            </Button>
          )}

          {esCoordinador && resumen.respondidas > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              destructive
              loading={reiniciando}
              className="flex-1 sm:flex-none"
              onClick={() => void pedirReinicio()}
            >
              <RotateCcw aria-hidden="true" />
              Reiniciar
            </Button>
          )}
        </div>
      </div>

      {visibles.length === 0 ? (
        <Card>
          <EmptyState
            title="Sin preguntas registradas en esta etapa"
            description={
              esCoordinador
                ? "Agrega preguntas clave de tus procedimientos e instrucciones desde Catálogo."
                : "El Coordinador aún no ha cargado preguntas para esta etapa."
            }
          />
        </Card>
      ) : verResumen ? (
        <Card className="overflow-hidden">
          <CardHeader divided>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SectionTitle as="h3" count={`${resumen.correctas}/${resumen.total}`}>
                Resumen de evaluación
              </SectionTitle>
              <Badge
                variant={resumen.porcentaje >= 80 ? "success" : "warning"}
                size="sm"
              >
                {`${resumen.porcentaje}% de aciertos`}
              </Badge>
            </div>
            <p className="text-body-sm text-muted-foreground">
              {`${resumen.respondidas} de ${resumen.total} respondidas · ${porReforzar.length} por reforzar.`}
            </p>
          </CardHeader>

          <CardContent className="space-y-4 pt-(--card-padding)">
            <Progress value={resumen.porcentaje} aria-label={`Aciertos en evaluación: ${resumen.porcentaje}%`} />

            {porReforzar.length === 0 ? (
              <p className="text-body-md text-foreground">
                {resumen.respondidas === resumen.total
                  ? "Todas las preguntas de esta vista fueron respondidas correctamente."
                  : "Sin errores en las preguntas respondidas hasta ahora."}
              </p>
            ) : (
              <div className="space-y-2">
                <p className="text-label-sm text-foreground">Preguntas por reforzar</p>
                <ul className="divide-y rounded-md border">
                  {porReforzar.map(({ pregunta, idx }) => (
                    <li key={pregunta.id}>
                      <button
                        type="button"
                        onClick={() => abrirPregunta(idx)}
                        className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors duration-(--motion-fast-duration) hover:bg-row-hover"
                      >
                        <span className="min-w-0 flex-1 text-body-md text-foreground">
                          {`${idx + 1}. ${pregunta.pregunta}`}
                        </span>
                        <span className="shrink-0 text-body-sm text-primary-text">Revisar</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      ) : actual && (
        <Card className="overflow-hidden">
          <CardHeader divided className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-body-sm text-muted-foreground">
                {`Pregunta ${indiceSeguro + 1} de ${visibles.length} · ${ETIQUETA_ETAPA[actual.etapa]} · ${ETIQUETA_BLOQUE[actual.bloque]}`}
              </p>
              {respActual ? (
                <Badge variant={respActual.es_correcta ? "success" : "destructive"} size="sm">
                  {respActual.es_correcta ? "Correcta" : "Por reforzar"}
                </Badge>
              ) : (
                <Badge variant="outline" size="sm">Sin responder</Badge>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-body-sm text-muted-foreground">
                <span>{`Respondidas: ${resumen.respondidas} de ${resumen.total}`}</span>
                <span>{`Aciertos: ${resumen.correctas}/${resumen.total} (${resumen.porcentaje}%)`}</span>
              </div>
              <Progress value={progresoRespondidas} aria-label={`Avance respondido: ${progresoRespondidas}%`} />
            </div>
          </CardHeader>

          <CardContent key={actual.id} className="step-enter space-y-4 pt-(--card-padding)">
            <h3 className="text-heading-md text-foreground">{actual.pregunta}</h3>

            <div className="grid gap-2" role="group" aria-label={actual.pregunta}>
              {actual.opciones.map((texto, opcionIdx) => {
                const elegida = respActual?.opcion_elegida === opcionIdx
                const esLaCorrecta = opcionIdx === actual.respuesta_correcta
                const mostrarMarcaCorrecta = (Boolean(respActual) || mostrarClave) && esLaCorrecta
                const mostrarMarcaError = elegida && respActual && !respActual.es_correcta
                const ocupada = enviandoId === actual.id

                const bloqueada = !puedeResponder || Boolean(respActual) || ocupada

                return (
                  <button
                    key={`${actual.id}-${opcionIdx}`}
                    type="button"
                    disabled={bloqueada}
                    aria-pressed={elegida}
                    onClick={() => void elegirOpcion(actual.id, opcionIdx)}
                    className={cn(
                      "ui-press-morph flex min-h-11 w-full items-center gap-3 rounded-md border bg-card px-3 py-2 text-left transition-[background-color,border-color,color] duration-(--motion-fast-duration)",
                      bloqueada ? "cursor-default" : "cursor-pointer hover:bg-row-hover",
                      elegida && respActual?.es_correcta && "border-success",
                      mostrarMarcaError && "border-destructive",
                      !elegida && mostrarMarcaCorrecta && mostrarClave && "border-primary text-primary-text",
                      respActual && !elegida && !mostrarMarcaCorrecta && "opacity-60",
                    )}
                  >
                    <span className="shrink-0 text-label-sm text-muted-foreground">
                      {`${LETRAS[opcionIdx] ?? opcionIdx + 1}.`}
                    </span>
                    <span className="min-w-0 flex-1 text-body-md text-foreground">{texto}</span>
                    {mostrarMarcaCorrecta && (
                      <BadgeCheck className="size-4 shrink-0 text-success" aria-hidden="true" />
                    )}
                    {mostrarMarcaError && (
                      <BadgeAlert className="size-4 shrink-0 text-destructive" aria-hidden="true" />
                    )}
                  </button>
                )
              })}
            </div>

            {respActual && (
              <div className="space-y-1 border-t pt-3">
                {actual.explicacion && (
                  <p className="text-body-md text-foreground">{actual.explicacion}</p>
                )}
                <p className="text-body-sm text-muted-foreground">
                  {`Respondida el ${formatFechaTabla(respActual.respondida_en.slice(0, 10))}.`}
                </p>
              </div>
            )}

            {!respActual && mostrarClave && actual.explicacion && (
              <p className="border-t pt-3 text-body-sm text-muted-foreground">
                {`Criterio: ${actual.explicacion}`}
              </p>
            )}
          </CardContent>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t px-(--card-padding) py-3">
            <CompactPager
              label="Navegación de preguntas"
              page={indiceSeguro + 1}
              totalPages={visibles.length}
              onPageChange={pagina => setIndice(pagina - 1)}
            />

            {indiceSeguro < visibles.length - 1 ? (
              <Button
                type="button"
                variant={respActual ? "default" : "outline"}
                size="sm"
                onClick={() => setIndice(i => Math.min(visibles.length - 1, i + 1))}
              >
                Siguiente
                <ArrowRight aria-hidden="true" />
              </Button>
            ) : (
              <Button
                type="button"
                variant="default"
                size="sm"
                onClick={() => setVerResumen(true)}
              >
                Ver resumen
              </Button>
            )}
          </div>
        </Card>
      )}
    </div>
  )
}
