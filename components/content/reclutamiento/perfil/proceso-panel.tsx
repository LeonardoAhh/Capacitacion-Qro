"use client"

import { useState } from "react"
import { BadgeCheck, Clock3, Send } from "lucide-react"
import { FichaLateral } from "@/components/content/ficha-lateral"
import { Alert, AlertDescription, AlertTitle, InlineError } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { ChoiceToggle, type ChoiceOption } from "@/components/ui/choice-toggle"
import { Field } from "@/components/ui/field"
import { ModalBody, ModalFooter } from "@/components/ui/responsive-shell"
import { Textarea } from "@/components/ui/textarea"
import { formatFechaCorta } from "@/lib/fechas"
import {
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

  const claveReset = open && proceso
    ? `${proceso.id}:${evaluacion?.nivel ?? ""}:${evaluacion?.comentario ?? ""}:${evaluacion?.solicitud_revision ? "1" : "0"}:${evaluacion?.solicitud_nota ?? ""}`
    : null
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

  const lineaMeta = [
    `Meta ${metaActual} (${p.meta_30}/${p.meta_60}/${p.meta_90})`,
    evaluacion?.evaluado_en ? `Validado ${formatFechaCorta(evaluacion.evaluado_en.slice(0, 10))}` : null,
    p.requiere_autorizacion_siempre ? "Siempre con autorización" : null,
  ].filter(Boolean).join(" · ")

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
        <div className="space-y-2">
          {p.descripcion && (
            <p className="text-body-md text-muted-foreground">{p.descripcion}</p>
          )}
          <p className="text-body-sm text-muted-foreground">{lineaMeta}</p>
        </div>

        {solicitudActiva && (
          <Alert variant="warning" role="status">
            <Clock3 className="size-4" aria-hidden="true" />
            <AlertTitle>Revisión solicitada</AlertTitle>
            <AlertDescription className="text-body-sm text-muted-foreground">
              {evaluacion?.solicitud_nota || "El analista solicitó validar el siguiente nivel."}
            </AlertDescription>
          </Alert>
        )}

        {esCoordinador ? (
          <div className="space-y-4 border-t pt-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-label-sm text-foreground">Nivel ILUO</span>
                <Badge variant={permiso.variant} size="sm">{permiso.etiqueta}</Badge>
              </div>
              <ChoiceToggle
                id={`iluo-nivel-${p.id}`}
                label="Nivel ILUO"
                hideLabel
                value={nivelSeleccionado}
                options={OPCIONES_NIVEL}
                onChange={setNivelSeleccionado}
                className="grid-cols-3 sm:grid-cols-5"
              />
            </div>

            <Field label="Observaciones">
              <Textarea
                rows={3}
                value={comentario}
                onChange={e => setComentario(e.target.value)}
                placeholder="Evidencia o notas de validación"
              />
            </Field>
          </div>
        ) : (
          <div className="space-y-4 border-t pt-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-body-md text-foreground">
                {nivelActual ? `${nivelActual} · ${INFO_NIVEL[nivelActual].nombre}` : "Sin evaluar"}
              </span>
              <Badge variant={permiso.variant} size="sm">{permiso.etiqueta}</Badge>
            </div>

            {evaluacion?.comentario && (
              <p className="text-body-md text-muted-foreground">{evaluacion.comentario}</p>
            )}

            {puedeSolicitar && (
              <Field label={solicitudActiva ? "Nota de tu solicitud" : "Evidencia para revisión"}>
                <Textarea
                  rows={3}
                  value={notaSolicitud}
                  onChange={e => setNotaSolicitud(e.target.value)}
                  placeholder="Opcional: qué ya completaste para subir de nivel"
                />
              </Field>
            )}
          </div>
        )}

        <InlineError>{error}</InlineError>
      </ModalBody>

      {esCoordinador ? (
        <ModalFooter
          onCancel={onClose}
          confirmLabel={solicitudActiva ? "Validar y guardar" : "Guardar"}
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
