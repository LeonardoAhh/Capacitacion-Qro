"use client"

import { useEffect, useId, useState } from "react"
import { BadgeAlert } from "lucide-react"
import { Alert, AlertDescription, InlineError } from "@/components/ui/alert"
import { ChoiceToggle } from "@/components/ui/choice-toggle"
import { DateTextInput } from "@/components/ui/date-text-input"
import { Field } from "@/components/ui/field"
import { ModalBody, ModalFooter } from "@/components/ui/responsive-shell"
import { FichaLateral } from "@/components/content/ficha-lateral"
import { RECORD_FIELDS_INLINE, RecordField } from "@/components/ui/record-field"
import { Skeleton } from "@/components/ui/skeleton"
import { resumenVacaciones, textoDias, type ResumenVacaciones } from "@/lib/reclutamiento/vacaciones"
import { formatFechaTabla, hoyISO } from "@/lib/fechas"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import { notify } from "@/lib/notify"
import { solicitarAusencia } from "@/lib/reclutamiento/ausencias-datos"
import { useParametrosReclutamiento } from "@/lib/reclutamiento/parametros"
import {
  TIPOS_AUSENCIA, requiereExcepcion, validarAusencia,
  type BorradorAusencia, type TipoAusencia,
} from "@/lib/reclutamiento/ausencias"

const VACIO: BorradorAusencia = { tipo: "", inicio: "", fin: "" }

/**
 * Lo que se descontaría de estas fechas y cómo queda el saldo; lo calcula la base. Va con key por
 * fechas: cambiar una vuelve a consultar desde cero.
 */
function ResumenDias({ inicio, fin }: { inicio: string; fin: string }) {
  const [resultado, setResultado] = useState<{ resumen: ResumenVacaciones } | { error: string } | null>(null)
  useEffect(() => {
    let vigente = true
    resumenVacaciones(inicio, fin).then(
      resumen => { if (vigente) setResultado({ resumen }) },
      err => { if (vigente) setResultado({ error: err instanceof Error ? err.message : "No se pudieron calcular los días" }) },
    )
    return () => { vigente = false }
  }, [inicio, fin])

  if (!resultado) return <Skeleton aria-label="Calculando días" className="h-16 w-full rounded-md" />
  if ("error" in resultado) {
    return (
      <Alert variant="warning" role="status">
        <BadgeAlert className="size-4" aria-hidden="true" />
        <AlertDescription className="text-body-sm">{resultado.error}</AlertDescription>
      </Alert>
    )
  }
  const r = resultado.resumen
  const quedarian = r.saldo === null ? null : r.saldo - r.por_autorizar - r.descontar
  return (
    <dl className={RECORD_FIELDS_INLINE}>
      <RecordField inline label="Se descuentan">{textoDias(r.descontar)}</RecordField>
      {r.sabado_libre && <RecordField inline label="Sábado libre">{formatFechaTabla(r.sabado_libre)}, no se descuenta</RecordField>}
      {r.festivos > 0 && <RecordField inline label="Festivos">{textoDias(r.festivos)} sin descontar</RecordField>}
      {r.por_autorizar > 0 && <RecordField inline label="Por autorizar">{textoDias(r.por_autorizar)} de otras solicitudes</RecordField>}
      <RecordField inline label="Saldo">
        {r.saldo === null || quedarian === null ? "Dev aún no captura tu saldo" : (
          <>{textoDias(r.saldo)} → <span className={quedarian < 0 ? "text-warning-deep" : undefined}>te quedarían {textoDias(quedarian)}</span></>
        )}
      </RecordField>
    </dl>
  )
}

export function SolicitarAusenciaDialog({ open, onClose, onEnviada }: {
  open: boolean
  onClose: () => void
  /** Recibe el id de la solicitud enviada (p. ej. para abrir su ficha). */
  onEnviada: (id: string) => Promise<void> | void
}) {
  const id = useId()
  const [borrador, setBorrador] = useState<BorradorAusencia>(VACIO)
  // Un id por solicitud: reintentar el envío no la duplica.
  const [solicitudId, setSolicitudId] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const hoy = hoyISO()
  const { parametros } = useParametrosReclutamiento()

  useAlCambiar(open, abierto => {
    if (!abierto) return
    setBorrador(VACIO)
    setSolicitudId(crypto.randomUUID())
    setError(null)
  })

  const cambiar = (cambios: Partial<BorradorAusencia>) => {
    setBorrador(actual => ({ ...actual, ...cambios }))
    setError(null)
  }

  async function enviar() {
    const problema = validarAusencia(borrador, hoy)
    if (problema) { setError(problema); return }
    setEnviando(true)
    try {
      await solicitarAusencia(solicitudId, borrador.tipo as TipoAusencia, borrador.inicio, borrador.fin)
      notify.success("Solicitud enviada")
      await onEnviada(solicitudId)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar la solicitud")
    } finally {
      setEnviando(false)
    }
  }

  return (
    // Prueba: junto a la tabla desde lg (FichaLateral); en tablet y celular, hoja desde abajo.
    <FichaLateral open={open} titulo="Solicitar ausencia" onClose={onClose}>
      <ModalBody className="space-y-4">
        <ChoiceToggle id={`${id}-tipo`} label="Tipo" value={borrador.tipo} options={TIPOS_AUSENCIA}
          onChange={tipo => cambiar({ tipo })} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Desde">
            <DateTextInput id={`${id}-inicio`} value={borrador.inicio} onValueChange={inicio => cambiar({ inicio })} />
          </Field>
          <Field label="Hasta">
            <DateTextInput id={`${id}-fin`} value={borrador.fin} onValueChange={fin => cambiar({ fin })} />
          </Field>
        </div>

        {borrador.tipo === "vacaciones" && validarAusencia(borrador, hoy) === null && (
          <ResumenDias key={`${borrador.inicio}|${borrador.fin}`} inicio={borrador.inicio} fin={borrador.fin} />
        )}

        {parametros && requiereExcepcion(borrador, hoy, parametros.dias_anticipacion) && (
          <Alert variant="warning" role="status">
            <BadgeAlert className="size-4" aria-hidden="true" />
            <AlertDescription className="text-body-sm">
              Faltan menos de {parametros.dias_anticipacion} días: se enviará como excepción de anticipación.
            </AlertDescription>
          </Alert>
        )}
        <InlineError>{error}</InlineError>

        {parametros && (
          <section aria-labelledby={`${id}-politica`} className="space-y-1.5">
            <h3 id={`${id}-politica`} className="text-label-sm text-foreground">Antes de solicitar</h3>
            <ul className="list-disc space-y-1 pl-4 text-body-sm text-muted-foreground">
              {parametros.politica_ausencias.map(texto => {
                const linea = texto.replaceAll("{dias}", String(parametros.dias_anticipacion))
                return <li key={linea}>{linea}</li>
              })}
            </ul>
          </section>
        )}
      </ModalBody>
      <ModalFooter onCancel={onClose} onConfirm={() => void enviar()} confirmLabel="Enviar solicitud" saving={enviando} />
    </FichaLateral>
  )
}
