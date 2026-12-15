"use client"

import { useState } from "react"
import { BadgeAlert, BadgeCheck, Clock3, Send } from "lucide-react"
import { FichaLateral } from "@/components/content/ficha-lateral"
import { Alert, AlertDescription, AlertTitle, InlineError } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Cajetin } from "@/components/ui/cajetin"
import { ChoiceToggle, type ChoiceOption } from "@/components/ui/choice-toggle"
import { Field } from "@/components/ui/field"
import { RECORD_FIELDS_INLINE, RecordField } from "@/components/ui/record-field"
import { ModalBody, ModalFooter } from "@/components/ui/responsive-shell"
import { Textarea } from "@/components/ui/textarea"
import { formatFechaTabla } from "@/lib/fechas"
import {
  ETIQUETA_BLOQUE,
  INFO_NIVEL,
  metaParaEtapa,
  permisoDeProceso,
  type EtapaActual,
  type IluoEvaluacion,
  type IluoProceso,
  type NivelIluo,
} from "@/lib/reclutamiento/perfil"

type OpcionNivel = "ninguno" | NivelIluo

const OPCIONES_NIVEL: readonly ChoiceOption<OpcionNivel>[] = [
  { value: "ninguno", label: "Sin", ariaLabel: "Sin evaluar" },
  { value: "I", label: "I", ariaLabel: "I: Inducción" },
  { value: "L", label: "L", ariaLabel: "L: Con autorización" },
  { value: "U", label: "U", ariaLabel: "U: Autónomo" },
  { value: "O", label: "O", ariaLabel: "O: Puede entrenar" },
]

export function ProcesoPanel({
  proceso,
  evaluacion,
  etapaActual,
  open,
  esCoordinador,
  puedeSolicitar,
  onClose,
  onGuardarEvaluacion,
  onSolicitarRevision,
}: {
  proceso: IluoProceso | null
  evaluacion: IluoEvaluacion | null
  etapaActual: EtapaActual
  open: boolean
  esCoordinador: boolean
  puedeSolicitar: boolean
  onClose: () => void
  onGuardarEvaluacion: (procesoId: string, nivel: NivelIluo | null, comentario: string | null) => Promise<void>
  onSolicitarRevision: (procesoId: string, activar: boolean, nota: string | null) => Promise<void>
}) {
  const [mostrado, setMostrado] = useState(proceso)
  if (proceso && proceso !== mostrado) setMostrado(proceso)

  const claveReset = open && proceso ? `${proceso.id}:${evaluacion?.nivel ?? ""}:${evaluacion?.comentario ?? ""}:${evaluacion?.solicitud_revision ? "1" : "0"}:${evaluacion?.solicitud_nota ?? ""}` : null
  const [claveAnterior, setClaveAnterior] = useState<string | null>(null)
  const [nivelSeleccionado, setNivelSeleccionado] = useState<OpcionNivel>("ninguno")
  const [comentario, setComentario] = useState("")
  const [notaSolicitud, setNotaSolicitud] = useState("")
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (claveReset !== claveAnterior) {
    setClaveAnterior(claveReset)
    setNivelSeleccionado(evaluacion?.nivel ?? "ninguno")
    setComentario(evaluacion?.comentario ?? "")
    setNotaSolicitud(evaluacion?.solicitud_nota ?? "")
    setError(null)
  }

  const p = mostrado
  if (!p) {
    return <FichaLateral open={false} titulo="Proceso" onClose={onClose}>{null}</FichaLateral>
  }

  const metaActual = metaParaEtapa(p, etapaActual)
  const nivelActual = evaluacion?.nivel ?? null
  const nivelVista = esCoordinador ? (nivelSeleccionado === "ninguno" ? null : nivelSeleccionado) : nivelActual
  const permiso = permisoDeProceso(p, nivelVista)
  const solicitudActiva = Boolean(evaluacion?.solicitud_revision)

  async function manejarGuardarEvaluacion() {
    if (!p) return
    setGuardando(true)
    setError(null)
    try {
      await onGuardarEvaluacion(p.id, nivelSeleccionado === "ninguno" ? null : nivelSeleccionado, comentario)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la evaluación")
    } finally {
      setGuardando(false)
    }
  }

  async function manejarSolicitud(activar: boolean) {
    if (!p) return
    setGuardando(true)
    setError(null)
    try {
      await onSolicitarRevision(p.id, activar, activar ? notaSolicitud : null)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar la solicitud")
    } finally {
      setGuardando(false)
    }
  }

  return (
    <FichaLateral open={open} titulo={p.nombre} onClose={onClose}>
      <ModalBody className="space-y-4">
        <Cajetin>
          <RecordField label="Bloque">{ETIQUETA_BLOQUE[p.bloque]}</RecordField>
          <RecordField label="Meta actual">{`${metaActual} · ${INFO_NIVEL[metaActual].nombre}`}</RecordField>
          <RecordField label="Nivel actual">
            {nivelActual ? `${nivelActual} · ${INFO_NIVEL[nivelActual].nombre}` : "Sin evaluar"}
          </RecordField>
          <RecordField label="Permiso">
            <Badge variant={permiso.variant} size="sm">{permiso.etiqueta}</Badge>
          </RecordField>
        </Cajetin>

        {p.descripcion && (
          <p className="text-body-md text-muted-foreground">{p.descripcion}</p>
        )}

        <dl className={RECORD_FIELDS_INLINE}>
          <RecordField inline label="Metas 30 / 60 / 90">
            {`D30: ${p.meta_30} · D60: ${p.meta_60} · D90: ${p.meta_90}`}
          </RecordField>
          {p.requiere_autorizacion_siempre && (
            <RecordField inline label="Candado">
              <span className="text-warning-deep">Siempre requiere visto bueno del Coordinador</span>
            </RecordField>
          )}
          {evaluacion?.evaluado_en && (
            <RecordField inline label="Última validación">
              {formatFechaTabla(evaluacion.evaluado_en.slice(0, 10))}
            </RecordField>
          )}
        </dl>

        {solicitudActiva && (
          <Alert variant="warning" role="status">
            <Clock3 className="size-4" aria-hidden="true" />
            <AlertTitle>Revisión solicitada por el analista</AlertTitle>
            <AlertDescription className="space-y-1 text-body-sm text-muted-foreground">
              {evaluacion?.solicitud_en && (
                <p>Enviada el {formatFechaTabla(evaluacion.solicitud_en.slice(0, 10))}.</p>
              )}
              {evaluacion?.solicitud_nota ? (
                <p className="text-foreground">{evaluacion.solicitud_nota}</p>
              ) : (
                <p>El analista indicó que está listo para validar el siguiente nivel.</p>
              )}
            </AlertDescription>
          </Alert>
        )}

        {esCoordinador ? (
          <div className="space-y-4 border-t pt-4">
            <ChoiceToggle
              id={`iluo-nivel-${p.id}`}
              label="Nivel ILUO asignado"
              value={nivelSeleccionado}
              options={OPCIONES_NIVEL}
              onChange={setNivelSeleccionado}
              className="grid-cols-3 sm:grid-cols-5"
            />

            <p className="text-body-sm text-muted-foreground">
              {nivelSeleccionado === "ninguno"
                ? "Aún no evaluado. El proceso aparecerá como pendiente de iniciar."
                : `${nivelSeleccionado} (${INFO_NIVEL[nivelSeleccionado].nombre}): ${INFO_NIVEL[nivelSeleccionado].resumen}`}
            </p>

            <Field
              label="Observaciones o evidencia de pase"
              hint="Ejemplo: publicó 3 vacantes sin correcciones o entregó expedientes en corte Martes/Jueves."
            >
              <Textarea
                rows={3}
                value={comentario}
                onChange={e => setComentario(e.target.value)}
                placeholder="Notas para el analista o evidencia verificada"
              />
            </Field>
          </div>
        ) : (
          <div className="space-y-4 border-t pt-4">
            {evaluacion?.comentario && (
              <div className="space-y-1">
                <p className="text-label-sm text-foreground">Observaciones del Coordinador</p>
                <p className="text-body-md text-muted-foreground">{evaluacion.comentario}</p>
              </div>
            )}

            {puedeSolicitar && (
              <Field
                label={solicitudActiva ? "Nota enviada con tu solicitud" : "Evidencia para solicitar revisión"}
                hint="Opcional. Resume brevemente qué ya realizaste para subir de nivel."
              >
                <Textarea
                  rows={3}
                  value={notaSolicitud}
                  onChange={e => setNotaSolicitud(e.target.value)}
                  placeholder="Ejemplo: ya apliqué pruebas Matemáticas y Machover a 4 candidatos operativos"
                />
              </Field>
            )}
          </div>
        )}

        {p.requiere_autorizacion_siempre && (
          <p className="flex items-start gap-1.5 text-body-sm text-warning-deep">
            <BadgeAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span>Este proceso tiene candado permanente: siempre requiere validación del Coordinador.</span>
          </p>
        )}

        <InlineError>{error}</InlineError>
      </ModalBody>

      {esCoordinador ? (
        <ModalFooter
          onCancel={onClose}
          confirmLabel={solicitudActiva ? "Validar y guardar" : "Guardar evaluación"}
          confirmIcon={<BadgeCheck aria-hidden="true" />}
          onConfirm={() => void manejarGuardarEvaluacion()}
          saving={guardando}
        />
      ) : puedeSolicitar ? (
        <ModalFooter
          onCancel={onClose}
          cancelLabel="Cerrar"
          secondaryAction={
            solicitudActiva
              ? {
                  label: "Retirar solicitud",
                  variant: "ghost",
                  destructive: true,
                  onClick: () => void manejarSolicitud(false),
                }
              : undefined
          }
          confirmLabel={solicitudActiva ? "Actualizar nota" : "Solicitar revisión"}
          confirmIcon={<Send aria-hidden="true" />}
          onConfirm={() => void manejarSolicitud(true)}
          saving={guardando}
        />
      ) : (
        <ModalFooter onCancel={onClose} cancelLabel="Cerrar" />
      )}
    </FichaLateral>
  )
}
