"use client"

import { useId } from "react"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { daysFromToday, evalStatus, formatDate, type EstadoRG, type EvalStatus, type NuevoIngreso, type TipoContrato } from "@/lib/hooks"
import type { HitoNuevoIngreso } from "@/lib/desempeno/hitos-nuevo-ingreso"
import { formatFechaCorta } from "@/lib/fechas"
import { cn } from "@/lib/utils"

export interface SeguimientoValue {
  tipo_contrato: TipoContrato
  rg_rec_048: EstadoRG
}

const ORDINAL: Record<HitoNuevoIngreso, string> = { 1: "1er", 2: "2do", 3: "3er" }

/** Color de cada evaluación: solo lo que pide atención se resalta. */
const EVAL_TONE: Record<EvalStatus, string> = {
  completada: "text-foreground",
  disponible: "text-success",
  proxima: "text-warning-deep",
  hoy: "text-warning-deep",
  vencida: "text-destructive",
  pendiente: "text-foreground",
}

/** Misma etiqueta que `Label` para los datos que no son campo (Evaluaciones, o todo en solo lectura). */
const ETIQUETA = "text-body-md font-medium leading-none text-foreground"

/** Etiqueta con su fecha clave a la derecha, en corto ("Vence 4 dic"), en lugar de una línea abajo. */
function EtiquetaConFecha({ htmlFor, label, hint, alerta }: { htmlFor?: string; label: string; hint: string; alerta?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      {htmlFor ? <Label htmlFor={htmlFor}>{label}</Label> : <p className={ETIQUETA}>{label}</p>}
      <span className={cn("shrink-0 text-body-sm tabular-nums", alerta ? "text-destructive" : "text-muted-foreground")}>{hint}</span>
    </div>
  )
}

const fechaCorta = (iso: string | null) => iso ? formatFechaCorta(iso) : "—"

function evaluacionesDe(record: NuevoIngreso) {
  return ([1, 2, 3] as const).map(numero => {
    const fecha = record[`eval_${numero}_fecha`]
    const calificacion = record[`eval_${numero}_calificacion`]
    return { numero, fecha, calificacion, status: evalStatus(fecha, calificacion, numero) }
  })
}

function rgVencidoDe(record: NuevoIngreso, rg: EstadoRG) {
  const dias = daysFromToday(record.fecha_vencimiento_rg)
  return rg !== "Entregado" && dias !== null && dias < 0
}

/**
 * Seguimiento de ingreso (subvista de la ficha del empleado): las 3 evaluaciones en una línea, con
 * color según su estado, y Contrato y RG-REC-048, que se guardan solos. Ingreso y jefe no se repiten:
 * ya están en los datos del empleado.
 */
export function SeguimientoIngresoFields({ record, value, readOnly, onChange }: {
  record: NuevoIngreso
  value: SeguimientoValue
  readOnly?: boolean
  onChange: (value: SeguimientoValue) => void
}) {
  const fieldId = useId()
  const evaluaciones = evaluacionesDe(record)
  const rgVencido = rgVencidoDe(record, value.rg_rec_048)

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className={ETIQUETA}>Evaluaciones</p>
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-body-md tabular-nums">
          {evaluaciones.map(evaluacion => (
            <li key={evaluacion.numero} className={EVAL_TONE[evaluacion.status]}>
              <span className="text-muted-foreground">{ORDINAL[evaluacion.numero]}</span> {formatDate(evaluacion.fecha)}
              {evaluacion.calificacion != null && <span className="text-muted-foreground"> · {evaluacion.calificacion}</span>}
            </li>
          ))}
        </ul>
      </div>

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
    </div>
  )
}
