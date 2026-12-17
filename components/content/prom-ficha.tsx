"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useContextoAsistente } from "@/lib/asistente/contexto-pantalla"
import { useState } from "react"
import {
  ArrowUpRight,
  Trash2,
  ClipboardPenLine,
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
import { Cajetin } from "@/components/ui/cajetin"
import { RecordField } from "@/components/ui/record-field"
import { ModalBody, ModalFooter } from "@/components/ui/responsive-shell"
import { FichaLateral } from "@/components/content/ficha-lateral"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { EXAM_DIALOG_COPY, formatPromotionDate, PROMOTION_DIALOG_COPY } from "@/lib/promociones/dialog-config"
import { getPromotionRowView } from "@/lib/promociones/table-view"
import type { EmpleadoPromocion, ExamenPromocionInput, RegistrarPromocionInput } from "@/lib/promociones/types"
import { notify } from "@/lib/notify"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { PromRegistrar } from "./prom-registrar"
import { PromCapturarExamen } from "./prom-capturar-examen"
import { getUnavailableCategoryLabel } from "@/lib/promociones/table-config"
import { calcularAptitud, calcularDesbloqueoExamen, formatMeses, isHabilitado, puedeRegistrarPromocion } from "@/lib/promociones/utils"
import { AptitudBadge, CriterioRow } from "./prom-shared"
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
              <p className="text-body-md text-foreground">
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
              className="shrink-0"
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
 * Ficha de promoción junto a la tabla (FichaLateral, como Candidatos): resumen en cajetín, pestañas
 * de Criterios, Evaluaciones y Cursos faltantes, y abajo la acción que sigue. Otra fila la cambia
 * sin cerrarla.
 */
type Vista = "ficha" | "registrar" | "examen" | "borrarExamen"

export function PromFicha({ empleado, open, isReadOnly, onClose, onRegistrar, onGuardarExamen }: {
  empleado: EmpleadoPromocion | null
  open: boolean
  isReadOnly: boolean
  onClose: () => void
  /** Devuelve true si se guardó. */
  onRegistrar: (empleado: EmpleadoPromocion, datos: RegistrarPromocionInput) => Promise<boolean>
  onGuardarExamen: (empleado: EmpleadoPromocion, datos: ExamenPromocionInput) => Promise<void>
}) {
  // Mientras la ficha se cierra sigue mostrando al último empleado.
  const [mostrado, setMostrado] = useState(empleado)
  if (empleado && empleado !== mostrado) setMostrado(empleado)
  const [section, setSection] = useState<DetalleSection>("criterios")
  const [vista, setVista] = useState<Vista>("ficha")
  const [borrando, setBorrando] = useState(false)
  // Cada empleado que se abre parte de su ficha, no de la vista de registro del anterior.
  const actual = open ? empleado?.id ?? null : null
  const [abiertoPara, setAbiertoPara] = useState<string | null>(null)
  if (actual !== abiertoPara) {
    setAbiertoPara(actual)
    setVista("ficha")
  }
  const e = mostrado
  useContextoAsistente("ficha-promocion", {
    "Empleado en promoción": open && empleado ? `${empleado.numero ? `#${empleado.numero} ` : ""}${nombrePropio(empleado.nombre)}` : null,
    "Puesto actual": open && empleado ? empleado.puesto : null,
    "Promoción a": open && empleado ? empleado.regla?.promocionA : null,
  })
  if (!e) return <FichaLateral open={false} titulo="Ficha de promoción" onClose={onClose}>{null}</FichaLateral>

  const conCategoria = isHabilitado(e.puesto) || e.regla != null
  const registrar = conCategoria && puedeRegistrarPromocion(e)
  const cursosFaltantes = e.cursosRequeridos.filter(curso => !curso.completado).length

  const alResumen = () => setVista("ficha")
  if (vista === "registrar") {
    return (
      <FichaLateral open={open} titulo={PROMOTION_DIALOG_COPY.title} onClose={onClose}>
        <PromRegistrar empleado={e} isReadOnly={isReadOnly} onAtras={alResumen}
          onRegistrar={datos => onRegistrar(e, datos)} />
      </FichaLateral>
    )
  }
  if (vista === "examen") {
    return (
      <FichaLateral open={open} titulo={EXAM_DIALOG_COPY.title} onClose={onClose}>
        <PromCapturarExamen empleado={e} isReadOnly={isReadOnly} onAtras={alResumen}
          onBorrar={() => setVista("borrarExamen")} onGuardar={datos => onGuardarExamen(e, datos)} />
      </FichaLateral>
    )
  }
  if (vista === "borrarExamen") {
    return (
      <FichaLateral open={open} titulo="¿Eliminar examen?" onClose={onClose}>
        <ModalBody>
          <p className="text-body-md text-muted-foreground">
            Se eliminará la calificación de examen {e.numero ? `del empleado ${e.numero}` : `de ${nombrePropio(e.nombre)}`}. No se puede deshacer.
          </p>
        </ModalBody>
        <ModalFooter onCancel={() => setVista("examen")} cancelLabel="Atrás" confirmLabel="Eliminar" confirmVariant="destructive"
          saving={borrando} confirmIcon={<Trash2 aria-hidden="true" />}
          onConfirm={async () => {
            setBorrando(true)
            try {
              await onGuardarExamen(e, { fechaExamen: "", calExamen: null, intentosPrevios: e.intentosExamen, nuevoIntento: false })
              alResumen()
            } catch (cause: unknown) {
              notify.error(describeSupabaseError(cause, EXAM_DIALOG_COPY.deleteError))
            } finally {
              setBorrando(false)
            }
          }} />
      </FichaLateral>
    )
  }

  return (
    <FichaLateral open={open} titulo={nombrePropio(e.nombre)} onClose={onClose}>
      <ModalBody className="space-y-4">
        <Cajetin>
          <RecordField label="Estado">
            {conCategoria
              ? <AptitudBadge status={calcularAptitud(e)} hasta={calcularDesbloqueoExamen(e)} />
              : <Badge variant="outline" size="sm" className="text-muted-foreground">{getUnavailableCategoryLabel(e.puesto)}</Badge>}
          </RecordField>
          <RecordField label="Puesto">{nombrePropio(e.puesto) || null}</RecordField>
          <RecordField label="Promoción a">{e.regla?.promocionA ? nombrePropio(e.regla.promocionA) : null}</RecordField>
          <RecordField label="Sección">{e.area ? nombrePropio(e.area) : null}</RecordField>
        </Cajetin>

        <Tabs value={section} onValueChange={value => setSection(value as DetalleSection)}>
          <TabsList aria-label="Apartados de la ficha de promoción">
            <TabsTrigger value="criterios">
              <ListChecks aria-hidden="true" />
              Criterios
            </TabsTrigger>
            <TabsTrigger value="evaluaciones">
              <ChartNoAxesColumnIncreasing aria-hidden="true" />
              Evaluaciones
              {e.evaluaciones.length > 0 && <span className="text-muted-foreground">· {e.evaluaciones.length}</span>}
            </TabsTrigger>
            <TabsTrigger value="cursos">
              <BookOpen aria-hidden="true" />
              Cursos
              {cursosFaltantes > 0 && <span className="text-muted-foreground">· {cursosFaltantes}</span>}
            </TabsTrigger>
          </TabsList>

          <div className="mt-4">
            <AutoHeight>
              <TabsContent value="criterios" className="mt-0"><CriteriosSection empleado={e} /></TabsContent>
              <TabsContent value="evaluaciones" className="mt-0"><EvaluacionesSection empleado={e} /></TabsContent>
              <TabsContent value="cursos" className="mt-0"><CursosSection empleado={e} /></TabsContent>
            </AutoHeight>
          </div>
        </Tabs>
      </ModalBody>
      {conCategoria && (
        <ModalFooter
          onConfirm={() => setVista(registrar ? "registrar" : "examen")}
          confirmLabel={registrar ? "Registrar promoción" : "Capturar examen"}
          confirmIcon={registrar ? <ArrowUpRight aria-hidden="true" /> : <ClipboardPenLine aria-hidden="true" />}
        />
      )}
    </FichaLateral>
  )
}
