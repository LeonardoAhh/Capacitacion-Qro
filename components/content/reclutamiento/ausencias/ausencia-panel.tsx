"use client"

import { useEffect, useState } from "react"
import { BadgeCheck, CircleX, Trash2 } from "lucide-react"
import { FichaLateral } from "@/components/content/ficha-lateral"
import { Badge } from "@/components/ui/badge"
import { Cajetin } from "@/components/ui/cajetin"
import { RECORD_FIELDS_INLINE, RecordField } from "@/components/ui/record-field"
import { ModalBody, ModalFooter } from "@/components/ui/responsive-shell"
import { formatFechaTabla } from "@/lib/fechas"
import { ESTADO_AUSENCIA, etiquetaTipo, type Ausencia } from "@/lib/reclutamiento/ausencias"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { saldoVacacionesDe, textoDias, type SaldoVacaciones } from "@/lib/reclutamiento/vacaciones"

/** Saldo de vacaciones de quien solicitó (la base lo calcula); key por cuenta y estado: se relee al autorizar. */
function SaldoSolicitante({ usuario }: { usuario: string }) {
  const [saldo, setSaldo] = useState<SaldoVacaciones | "error" | null>(null)
  useEffect(() => {
    let vigente = true
    saldoVacacionesDe(usuario).then(dato => { if (vigente) setSaldo(dato) }, () => { if (vigente) setSaldo("error") })
    return () => { vigente = false }
  }, [usuario])
  const texto = saldo === null ? "…"
    : saldo === "error" ? "No se pudo leer"
    : !saldo.numero_empleado ? "Cuenta sin número de empleado"
    : saldo.saldo == null ? "Sin capturar"
    : `${textoDias(saldo.saldo)}${saldo.por_autorizar ? ` · ${textoDias(saldo.por_autorizar)} por autorizar` : ""}`
  return <RecordField inline label="Saldo">{texto}</RecordField>
}

/**
 * Prueba: ficha de una solicitud de ausencia en FichaLateral, con las acciones que antes iban en el
 * menú de la fila: Autorizar y Rechazar (dev, pendientes) y Eliminar (pendientes propias, o dev).
 */
export function AusenciaPanel({ ausencia, open, esDev, userId, ocupada, onClose, onRevisar, onEliminar }: {
  ausencia: Ausencia | null
  open: boolean
  esDev: boolean
  userId: string | null
  /** Hay una acción en curso sobre esta solicitud. */
  ocupada: boolean
  onClose: () => void
  onRevisar: (ausencia: Ausencia, estado: "autorizada" | "rechazada") => void
  /** Devuelve false si falló (y ya avisó el error). */
  onEliminar: (ausencia: Ausencia) => Promise<boolean>
}) {
  // Mientras la ficha se cierra sigue mostrando la última solicitud.
  const [mostrada, setMostrada] = useState(ausencia)
  if (ausencia && ausencia !== mostrada) setMostrada(ausencia)
  const [eliminando, setEliminando] = useState(false)
  // Otra solicitud (o volver a abrir) empieza en la ficha, no en la confirmación.
  const actual = open ? ausencia?.id ?? null : null
  const [abiertaPara, setAbiertaPara] = useState<string | null>(null)
  if (actual !== abiertaPara) {
    setAbiertaPara(actual)
    setEliminando(false)
  }

  const a = mostrada
  if (!a) return <FichaLateral open={false} titulo="Solicitud" onClose={onClose}>{null}</FichaLateral>

  const pendiente = a.estado === "pendiente"
  const puedeEliminar = pendiente && (esDev || a.solicitante_id === userId)
  const puedeRevisar = esDev && pendiente
  const estado = ESTADO_AUSENCIA[a.estado]

  return (
    <FichaLateral open={open} titulo={eliminando ? "¿Eliminar solicitud?" : nombrePropio(a.solicitante_nombre)} onClose={onClose}>
      <ModalBody>
        {eliminando ? (
          <p className="text-body-md text-muted-foreground">
            Se eliminará la solicitud «{etiquetaTipo(a.tipo)}» de {nombrePropio(a.solicitante_nombre)}. No se puede deshacer.
          </p>
        ) : (
          <div className="space-y-4">
            <Cajetin>
              <RecordField label="Tipo">{etiquetaTipo(a.tipo)}</RecordField>
              <RecordField label="Estado"><Badge variant={estado.tono} size="sm">{estado.label}</Badge></RecordField>
              <RecordField label="Desde">{formatFechaTabla(a.inicio)}</RecordField>
              <RecordField label="Hasta">{formatFechaTabla(a.fin)}</RecordField>
            </Cajetin>
            <dl className={RECORD_FIELDS_INLINE}>
              {a.tipo === "vacaciones" && a.dias_descontados !== null && (
                <RecordField inline label={a.estado === "autorizada" ? "Se descontaron" : "Se descuentan"}>{textoDias(a.dias_descontados)}</RecordField>
              )}
              {a.tipo === "vacaciones" && <SaldoSolicitante key={`${a.solicitante_id}-${a.estado}`} usuario={a.solicitante_id} />}
              <RecordField inline label="Solicitada">{formatFechaTabla(a.solicitada_en.slice(0, 10))}</RecordField>
              {a.revisada_en && <RecordField inline label="Revisada">{formatFechaTabla(a.revisada_en.slice(0, 10))}</RecordField>}
              {a.requiere_excepcion && <RecordField inline label="Anticipación"><span className="text-warning-deep">Excepción de anticipación</span></RecordField>}
            </dl>
          </div>
        )}
      </ModalBody>
      {eliminando ? (
        <ModalFooter onCancel={() => setEliminando(false)} cancelLabel="Atrás" confirmLabel="Eliminar" confirmVariant="destructive" saving={ocupada}
          onConfirm={async () => { if (await onEliminar(a)) onClose() }} />
      ) : (puedeEliminar || puedeRevisar) && (
        <ModalFooter
          secondaryAction={puedeEliminar ? { label: "Eliminar", icon: <Trash2 aria-hidden="true" />, onClick: () => setEliminando(true), variant: "ghost", destructive: true } : undefined}
          actions={puedeRevisar ? [{ label: "Rechazar", icon: <CircleX aria-hidden="true" />, onClick: () => onRevisar(a, "rechazada"), disabled: ocupada }] : undefined}
          onConfirm={puedeRevisar ? () => onRevisar(a, "autorizada") : undefined}
          confirmLabel="Autorizar" confirmIcon={<BadgeCheck aria-hidden="true" />} confirmDisabled={ocupada}
        />
      )}
    </FichaLateral>
  )
}
