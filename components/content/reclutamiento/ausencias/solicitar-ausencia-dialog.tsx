"use client"

import { useId, useState } from "react"
import { BadgeAlert } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { ChoiceToggle } from "@/components/ui/choice-toggle"
import { DateTextInput } from "@/components/ui/date-text-input"
import { Label } from "@/components/ui/label"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { hoyISO } from "@/lib/fechas"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import { notify } from "@/lib/notify"
import { solicitarAusencia } from "@/lib/reclutamiento/ausencias-datos"
import { useParametrosReclutamiento } from "@/lib/reclutamiento/parametros"
import {
  TIPOS_AUSENCIA, requiereExcepcion, validarAusencia,
  type BorradorAusencia, type TipoAusencia,
} from "@/lib/reclutamiento/ausencias"

const VACIO: BorradorAusencia = { tipo: "", inicio: "", fin: "" }

export function SolicitarAusenciaDialog({ open, onClose, onEnviada }: {
  open: boolean
  onClose: () => void
  onEnviada: () => Promise<void> | void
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
      await onEnviada()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar la solicitud")
    } finally {
      setEnviando(false)
    }
  }

  return (
    <ResponsiveShell open={open} onClose={onClose} size="sm" title="Solicitar ausencia" description="Pide autorización para vacaciones o un permiso">
      <ModalHeader title="Solicitar ausencia" subtitle="Pide autorización para vacaciones o un permiso" onClose={onClose} />
      <ModalBody className="space-y-4">
        <ChoiceToggle id={`${id}-tipo`} label="Tipo" value={borrador.tipo} options={TIPOS_AUSENCIA}
          onChange={tipo => cambiar({ tipo })} />
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label htmlFor={`${id}-inicio`}>Desde</Label>
            <DateTextInput id={`${id}-inicio`} value={borrador.inicio} onValueChange={inicio => cambiar({ inicio })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${id}-fin`}>Hasta</Label>
            <DateTextInput id={`${id}-fin`} value={borrador.fin} onValueChange={fin => cambiar({ fin })} />
          </div>
        </div>

        {parametros && requiereExcepcion(borrador, hoy, parametros.dias_anticipacion) && (
          <Alert variant="warning" role="status">
            <BadgeAlert className="size-4" aria-hidden="true" />
            <AlertDescription className="text-body-sm">
              Faltan menos de {parametros.dias_anticipacion} días: se enviará como excepción de anticipación.
            </AlertDescription>
          </Alert>
        )}
        {error && <p role="alert" className="text-body-sm text-destructive">{error}</p>}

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
    </ResponsiveShell>
  )
}
