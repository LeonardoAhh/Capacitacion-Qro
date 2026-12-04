"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useState } from "react"
import {
  BookOpen,
  ChartNoAxesColumnIncreasing,
  Circle,
  BadgeCheck,
  ListChecks,
  BadgeAlert,
} from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { AutoHeight } from "@/components/ui/auto-height"
import { Badge } from "@/components/ui/badge"
import { FloatingDetailPanel, type FloatingDetailNavigation } from "@/components/ui/floating-detail-panel"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { formatPromotionDate } from "@/lib/promociones/dialog-config"
import { getPromotionRowView } from "@/lib/promociones/table-view"
import type { EmpleadoPromocion } from "@/lib/promociones/types"
import { calcularDesbloqueoExamen, formatMeses } from "@/lib/promociones/utils"
import { CriterioRow } from "./prom-shared"
import { Pista } from "@/components/ui/tooltip"

type DetalleSection = "criterios" | "evaluaciones" | "cursos"

/** Convierte YYYY-MM-DD a DD/MM/YYYY; otros formatos se dejan igual. */
function formatDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10).split("-").reverse().join("/") : value
}

function CriteriosSection({ empleado }: { empleado: EmpleadoPromocion }) {
  const { regla } = empleado
  if (!regla) {
    return (
      <Alert variant="warning" role="status">
        <BadgeAlert aria-hidden="true" className="size-4" />
        <AlertDescription>El puesto no tiene una regla de promoción configurada.</AlertDescription>
      </Alert>
    )
  }

  const view = getPromotionRowView(empleado)
  const fechaDesbloqueo = calcularDesbloqueoExamen(empleado)
  const examenValor = empleado.calificacionExamen != null ? empleado.calificacionExamen : "Sin captura"

  return (
    <div className="space-y-4">
      <div className="divide-y divide-border [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">
        <CriterioRow
          label="Temporalidad en el puesto"
          cumple={view.cumpleTemporalidad === true}
          valor={formatMeses(view.meses)}
          minimo={formatMeses(regla.minTemporalidadMeses)}
        />
        <CriterioRow
          label="Cursos completados"
          cumple={view.cumpleCursos === true}
          valor={view.porcentajeCompletado}
          minimo={regla.minPorcentajeCursos}
          unidad="%"
        />
        <CriterioRow
          label="Evaluación de desempeño"
          cumple={view.cumpleEvaluacion === true}
          valor={view.evaluacion ? view.evaluacion.calificacion : "Sin evaluar"}
          minimo={regla.minCalificacionEvaluacion}
        />
        {regla.minCalificacionExamen != null && (
          <CriterioRow
            label="Examen"
            cumple={view.cumpleExamen === true}
            valor={examenValor}
            minimo={regla.minCalificacionExamen}
          />
        )}
      </div>

      {fechaDesbloqueo && (
        <Alert variant="destructive">
          <BadgeAlert className="size-4" aria-hidden="true" />
          <AlertDescription>
            Límite de intentos agotado. Próximo intento disponible el {formatPromotionDate(fechaDesbloqueo)}.
          </AlertDescription>
        </Alert>
      )}
    </div>
  )
}

function EvaluacionesSection({ empleado }: { empleado: EmpleadoPromocion }) {
  if (!empleado.evaluaciones.length) {
    return (
      <p className="py-8 text-center text-body-sm text-muted-foreground">
        Sin evaluaciones registradas.
      </p>
    )
  }

  const minimo = empleado.regla?.minCalificacionEvaluacion
  const ordenadas = [...empleado.evaluaciones].sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())

  return (
    <ul className="divide-y divide-border">
      {ordenadas.map((evaluacion, index) => {
        const variant = minimo === undefined ? "outline" : evaluacion.calificacion >= minimo ? "success" : "destructive"
        return (
          <li key={`${evaluacion.fecha}-${index}`} className="flex min-h-(--control-height) items-center gap-3 py-3 first:pt-0 last:pb-0">
            <div className="grid min-w-0 flex-1 gap-0.5">
              <p className="text-body-md tabular-nums text-foreground">
                {formatDate(evaluacion.fecha)}
                {evaluacion.periodo && <span className="text-muted-foreground"> · {evaluacion.periodo}</span>}
              </p>
              {evaluacion.evaluador && (
                <p className="truncate text-body-sm text-muted-foreground">{evaluacion.evaluador}</p>
              )}
            </div>
            <Badge
              variant={variant}
              size="sm"
              className="shrink-0 tabular-nums"
              aria-label={`Calificación: ${evaluacion.calificacion}`}
            >
              {evaluacion.calificacion}
            </Badge>
          </li>
        )
      })}
    </ul>
  )
}

function CursosSection({ empleado }: { empleado: EmpleadoPromocion }) {
  if (!empleado.cursosRequeridos.length) {
    return (
      <p className="py-8 text-center text-body-sm text-muted-foreground">
        Sin cursos asignados para este puesto.
      </p>
    )
  }

  const pendientes = empleado.cursosRequeridos.filter(curso => !curso.completado)
  if (!pendientes.length) {
    return (
      <p className="flex items-center justify-center gap-2 py-8 text-body-sm text-muted-foreground">
        <BadgeCheck className="size-4 shrink-0 text-success" aria-hidden="true" />
        Completó todos los cursos requeridos.
      </p>
    )
  }

  return (
    <ul aria-label="Cursos pendientes" className="divide-y divide-border">
      {pendientes.map((curso, index) => (
        <li key={`${curso.nombre}-${index}`} className="flex items-center gap-2.5 py-2.5 first:pt-0 last:pb-0">
          <Circle className="size-4 shrink-0 text-muted-foreground/60" aria-hidden="true" />
          <Pista texto={nombrePropio(curso.nombre)}><span className="min-w-0 flex-1 truncate text-body-md text-foreground">
            {nombrePropio(curso.nombre)}
          </span></Pista>
        </li>
      ))}
    </ul>
  )
}

/**
 * Detalle de promoción de un empleado en modal lg con pestañas de línea inferior
 * (Criterios, Evaluaciones y Cursos faltantes) y alto animado vía AutoHeight.
 */
export function PromDetalleModal({ empleado, navigation, onClose }: {
  empleado: EmpleadoPromocion
  navigation?: FloatingDetailNavigation
  onClose: () => void
}) {
  const [section, setSection] = useState<DetalleSection>("criterios")
  const cursosFaltantes = empleado.cursosRequeridos.filter(curso => !curso.completado).length
  const heading = empleado.numero ? `Empleado ${empleado.numero}` : nombrePropio(empleado.nombre)

  return (
    <FloatingDetailPanel
      title={`Detalle de promoción: ${nombrePropio(empleado.nombre)}`}
      description="Criterios de promoción, evaluaciones de desempeño y cursos pendientes del empleado."
      size="md"
      navigation={navigation ? { ...navigation, showCount: false } : undefined}
      onClose={onClose}
      header={<h2 className="truncate text-heading-md text-foreground">{heading}</h2>}
    >
      <div className="px-(--card-padding) pb-(--card-padding)">
        <Tabs value={section} onValueChange={value => setSection(value as DetalleSection)}>
          <TabsList aria-label="Apartados del detalle de promoción">
            <TabsTrigger value="criterios">
              <ListChecks aria-hidden="true" />
              Criterios
            </TabsTrigger>
            <TabsTrigger value="evaluaciones">
              <ChartNoAxesColumnIncreasing aria-hidden="true" />
              Evaluaciones
              {empleado.evaluaciones.length > 0 && (
                <span className="tabular-nums text-muted-foreground">· {empleado.evaluaciones.length}</span>
              )}
            </TabsTrigger>
            <TabsTrigger value="cursos">
              <BookOpen aria-hidden="true" />
              Cursos
              {cursosFaltantes > 0 && (
                <span className="tabular-nums text-muted-foreground">· {cursosFaltantes}</span>
              )}
            </TabsTrigger>
          </TabsList>

          <div className="mt-4">
            <AutoHeight>
              <TabsContent value="criterios" className="mt-0">
                <CriteriosSection empleado={empleado} />
              </TabsContent>
              <TabsContent value="evaluaciones" className="mt-0">
                <EvaluacionesSection empleado={empleado} />
              </TabsContent>
              <TabsContent value="cursos" className="mt-0">
                <CursosSection empleado={empleado} />
              </TabsContent>
            </AutoHeight>
          </div>
        </Tabs>
      </div>
    </FloatingDetailPanel>
  )
}
