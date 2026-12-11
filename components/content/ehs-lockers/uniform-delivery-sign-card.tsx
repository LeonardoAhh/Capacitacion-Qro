"use client"

import { useState } from "react"
import { BadgeCheck } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { SignaturePad } from "@/components/ui/signature-pad"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { formatVariantLabel, type UniformDeliveryMotivo, type UniformGender } from "./lockers-data"
import { MOTIVO_LABELS } from "./uniform-entitlement"

export interface PendingUniformDelivery {
  employeeId: string
  employeeNumero: string | null
  employeeNombre: string
  articulo: "Playera" | "Calzado"
  tipo: string
  color: string
  genero: UniformGender
  talla: string
  cantidad: number
  motivo: UniformDeliveryMotivo
  ciclo: string | null
}

interface UniformDeliverySignCardProps {
  pending: PendingUniformDelivery
  submitting: boolean
  /** `null`: firmó en papel (la entrega se registra sin firma digital). */
  onConfirm: (firmaSvg: string | null) => Promise<void>
  onCancel: () => void
}

/** Hoja inferior centrada (ResponsiveShell placement="bottom") para firmar la entrega de uniforme. */
export function UniformDeliverySignCard({
  pending,
  submitting,
  onConfirm,
  onCancel,
}: UniformDeliverySignCardProps) {
  const [firma, setFirma] = useState<string | null>(null)
  const [enPapel, setEnPapel] = useState(false)
  const employeeDisplay = nombrePropio(pending.employeeNombre)

  return (
    <ResponsiveShell
      open
      onClose={() => {
        if (!submitting) onCancel()
      }}
      size="md"
      placement="bottom"
      title="Firmar entrega de uniforme"
      description={`Confirmar entrega de ${pending.cantidad} ${pending.articulo} talla ${pending.talla} a ${employeeDisplay}`}
    >
      <ModalHeader
        title="Firmar entrega de uniforme"
        aside={
          <Badge variant="outline" size="sm">
            {MOTIVO_LABELS[pending.motivo]}
          </Badge>
        }
        onClose={submitting ? undefined : onCancel}
      />

      <ModalBody className="space-y-4">
        <div className="space-y-0.5">
          <p className="text-label-sm text-foreground">
            {pending.employeeNumero && (
              <span className="tabular-nums text-muted-foreground">{pending.employeeNumero} • </span>
            )}
            {employeeDisplay}
          </p>
          <p className="text-body-sm tabular-nums text-muted-foreground">
            Recibe {pending.cantidad} {formatVariantLabel(pending)}
          </p>
        </div>

        {!enPapel && (
          <SignaturePad
            label={`Firma de recibido: ${employeeDisplay}`}
            onChange={setFirma}
          />
        )}
        {/* Ya firmó el formato impreso: se registra la entrega sin firma digital. */}
        <div className="flex items-center gap-2">
          <Checkbox id="entrega-en-papel" checked={enPapel} disabled={submitting} onCheckedChange={valor => setEnPapel(valor === true)} />
          <Label htmlFor="entrega-en-papel" className="cursor-pointer">Ya firmó en papel</Label>
        </div>
      </ModalBody>

      <ModalFooter
        onCancel={onCancel}
        cancelDisabled={submitting}
        onConfirm={() => {
          if (enPapel) void onConfirm(null)
          else if (firma) void onConfirm(firma)
        }}
        confirmLabel="Confirmar y descontar"
        confirmIcon={<BadgeCheck className="size-4" aria-hidden="true" />}
        confirmDisabled={(!firma && !enPapel) || submitting}
        saving={submitting}
      />
    </ResponsiveShell>
  )
}
