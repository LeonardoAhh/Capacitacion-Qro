"use client"

import { useState } from "react"
import { RECORD_FIELDS_INLINE, RecordField } from "@/components/ui/record-field"
import { ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { ModalViews } from "@/components/ui/modal-views"
import { SignaturePad } from "@/components/ui/signature-pad"
import type { RolFirma } from "@/lib/desempeno/firmas"
import { nombrePropio } from "@/lib/texto/nombre-propio"

export interface ResumenFirma {
  nombre: string
  numero: string
  puesto?: string | null
  periodo: string
  calificacion?: number | null
  evaluador?: string | null
}

export interface Firmante {
  rol: RolFirma
  nombre: string
  /** Indicación breve sobre el cuadro (p. ej. "Pasa el equipo a…"). */
  indicacion: string
}

/**
 * Firma en pantalla de una evaluación: hoja que sube desde abajo con solo los datos para
 * reconocerla y un cuadro por cada firmante, uno tras otro. Al final guarda todas juntas.
 */
export function FirmarDialog({ open, resumen, firmantes, confirmLabel, onClose, onFirmar }: {
  open: boolean
  resumen: ResumenFirma
  firmantes: readonly Firmante[]
  confirmLabel: string
  onClose: () => void
  /** Guarda las firmas; devuelve false si falló (ya avisó el error) y el modal sigue abierto. */
  onFirmar: (firmas: { rol: RolFirma; nombre: string; firma: string }[]) => Promise<boolean>
}) {
  const [paso, setPaso] = useState(0)
  const [direccion, setDireccion] = useState(1)
  const [firmas, setFirmas] = useState<(string | null)[]>(() => firmantes.map(() => null))
  const [guardando, setGuardando] = useState(false)

  // Cada apertura empieza en el primer firmante y sin trazos.
  const [abiertoAntes, setAbiertoAntes] = useState(open)
  if (open !== abiertoAntes) {
    setAbiertoAntes(open)
    if (open) {
      setPaso(0)
      setFirmas(firmantes.map(() => null))
    }
  }

  const firmante = firmantes[paso]
  const ultimo = paso === firmantes.length - 1
  const ir = (siguiente: number) => {
    // Al volver, el cuadro de ese firmante empieza vacío: se firma de nuevo.
    if (siguiente < paso) setFirmas(actuales => actuales.map((firma, i) => i === siguiente ? null : firma))
    setDireccion(siguiente > paso ? 1 : -1)
    setPaso(siguiente)
  }
  const cerrar = () => { if (!guardando) onClose() }

  const firmar = async () => {
    if (firmas.some(firma => !firma)) return
    setGuardando(true)
    const ok = await onFirmar(firmantes.map((item, i) => ({ rol: item.rol, nombre: item.nombre, firma: firmas[i]! })))
      .catch(() => false)
    setGuardando(false)
    if (ok) onClose()
  }

  return (
    <ResponsiveShell open={open} onClose={cerrar} size="sm" placement="bottom" title={`Firmar evaluación de ${nombrePropio(resumen.nombre)}`}>
      <ModalHeader title="Firmar evaluación" step={firmantes.length > 1 ? { current: paso + 1, total: firmantes.length } : undefined} onClose={cerrar} />
      <ModalViews view={`firma-${paso}`} direction={direccion} focusOnEnter={false} header={(
        // Solo lo necesario para reconocer la evaluación; no se desliza entre firmantes.
        <dl className={`${RECORD_FIELDS_INLINE} mb-4 border-b pb-4`}>
          <RecordField inline label="Colaborador">{nombrePropio(resumen.nombre)} · #{resumen.numero}</RecordField>
          {resumen.puesto && <RecordField inline label="Puesto">{nombrePropio(resumen.puesto)}</RecordField>}
          <RecordField inline label="Periodo">{resumen.periodo}</RecordField>
          {resumen.calificacion != null && <RecordField inline label="Calificación">{resumen.calificacion}%</RecordField>}
          {resumen.evaluador && <RecordField inline label="Evaluador">{nombrePropio(resumen.evaluador)}</RecordField>}
        </dl>
      )}>
        <div className="space-y-3">
          <p className="text-body-md text-foreground">{firmante.indicacion}</p>
          {/* La clave reinicia el cuadro al cambiar de firmante; la firma ya hecha se conserva aparte. */}
          <SignaturePad key={firmante.rol} label={nombrePropio(firmante.nombre)}
            onChange={svg => setFirmas(actuales => actuales.map((firma, i) => i === paso ? svg : firma))} />
        </div>
      </ModalViews>
      <ModalFooter
        onCancel={paso > 0 ? () => ir(paso - 1) : cerrar}
        cancelLabel={paso > 0 ? "Atrás" : "Cancelar"}
        onConfirm={ultimo ? () => void firmar() : () => ir(paso + 1)}
        confirmLabel={ultimo ? confirmLabel : "Siguiente"}
        confirmDisabled={!firmas[paso]}
        saving={guardando}
      />
    </ResponsiveShell>
  )
}
