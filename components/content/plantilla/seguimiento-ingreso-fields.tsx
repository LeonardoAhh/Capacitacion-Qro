"use client"

import { useId } from "react"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { daysFromToday, type EstadoRG, type NuevoIngreso, type TipoContrato } from "@/lib/hooks"
import { formatFechaCorta } from "@/lib/fechas"
import { cn } from "@/lib/utils"

export interface SeguimientoValue {
  tipo_contrato: TipoContrato
  rg_rec_048: EstadoRG
}

/** Misma etiqueta que `Label` para los datos que no son campo (en solo lectura). */
const ETIQUETA = "text-body-md font-medium text-foreground"

/** Etiqueta con su fecha clave a la derecha, en corto ("Vence 4 dic"), en lugar de una línea abajo. */
function EtiquetaConFecha({ htmlFor, label, hint, alerta }: { htmlFor?: string; label: string; hint: string; alerta?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      {htmlFor ? <Label htmlFor={htmlFor}>{label}</Label> : <p className={ETIQUETA}>{label}</p>}
      <span className={cn("shrink-0 text-body-sm", alerta ? "text-destructive" : "text-muted-foreground")}>{hint}</span>
    </div>
  )
}

const fechaCorta = (iso: string | null) => iso ? formatFechaCorta(iso) : "—"

/** Solo las fechas que muestra: sirve el registro de nuevo ingreso o una fila de /pendientes. */
type FechasSeguimiento = Pick<NuevoIngreso, "termino_contrato" | "fecha_vencimiento_rg">

function rgVencidoDe(record: FechasSeguimiento, rg: EstadoRG) {
  const dias = daysFromToday(record.fecha_vencimiento_rg)
  return rg !== "Entregado" && dias !== null && dias < 0
}

/**
 * Seguimiento de ingreso (subvista de la ficha del empleado): Contrato y RG-REC-048, que se guardan
 * solos. Las fechas de las 3 evaluaciones están en la tabla de Plantilla; ingreso y jefe, en los datos
 * del empleado.
 */
export function SeguimientoIngresoFields({ record, value, readOnly, onChange }: {
  record: FechasSeguimiento
  value: SeguimientoValue
  readOnly?: boolean
  onChange: (value: SeguimientoValue) => void
}) {
  const fieldId = useId()
  const rgVencido = rgVencidoDe(record, value.rg_rec_048)

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="min-w-0 space-y-2">
        <EtiquetaConFecha htmlFor={readOnly ? undefined : `${fieldId}-contrato`} label="Contrato"
          hint={`Termina ${fechaCorta(record.termino_contrato)}`} />
        {readOnly ? (
          <p className="text-label-sm text-foreground">{value.tipo_contrato}</p>
        ) : (
          <Select value={value.tipo_contrato} onValueChange={tipo => onChange({ ...value, tipo_contrato: tipo as TipoContrato })}>
            <SelectTrigger id={`${fieldId}-contrato`}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="A prueba">A prueba</SelectItem>
              <SelectItem value="Indeterminado">Indeterminado</SelectItem>
            </SelectContent>
          </Select>
        )}
      </div>
      <div className="min-w-0 space-y-2">
        <EtiquetaConFecha htmlFor={readOnly ? undefined : `${fieldId}-rg`} label="RG-REC-048"
          hint={`Vence ${fechaCorta(record.fecha_vencimiento_rg)}`} alerta={rgVencido} />
        {readOnly ? (
          <p className={cn("text-label-sm", value.rg_rec_048 === "Entregado" ? "text-success" : rgVencido ? "text-destructive" : "text-warning-deep")}>
            {value.rg_rec_048}
          </p>
        ) : (
          <Select value={value.rg_rec_048} onValueChange={rg => onChange({ ...value, rg_rec_048: rg as EstadoRG })}>
            <SelectTrigger id={`${fieldId}-rg`}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="Pendiente">Pendiente</SelectItem>
              <SelectItem value="Entregado">Entregado</SelectItem>
            </SelectContent>
          </Select>
        )}
      </div>
    </div>
  )
}
