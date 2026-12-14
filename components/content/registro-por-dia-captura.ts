"use client"

import { useState } from "react"
import { notify } from "@/lib/notify"
import {
  formatCount, formatMinutes, isValidDate, MAX_CANTIDAD, recordDate, textosRegistro, tipoLabels, today,
  type RegistroPorDia, type RegistroPorDiaConfig, type ValoresDia,
} from "@/lib/plantilla/registros-por-dia"

type GuardarDia = (
  numeroEmpleado: string,
  fecha: string,
  valores: ValoresDia,
  anterior: ValoresDia | null,
) => Promise<{ success: true } | { success: false; error: string }>

/**
 * Captura de un día (incumplimiento, retardo u omisión) en Registros y en el asistente de
 * Incidencias: fecha, cantidad, minutos o tipos según `config`, partiendo de lo que ya hay ese
 * día en `records`. `save` valida, confirma si el día ya tenía registro y avisa al guardar.
 */
export function useCapturaPorDia({ config, numeroEmpleado, records, saving, guardar, onSaved, onFailed }: {
  config: RegistroPorDiaConfig
  numeroEmpleado: string
  records: readonly RegistroPorDia[]
  saving: boolean
  guardar: GuardarDia
  /** El día guardado, para ponerlo en la lista. */
  onSaved?: (record: RegistroPorDia) => void
  /** La base rechazó el guardado: la lista puede estar desactualizada. */
  onFailed?: () => void
}) {
  const [date, setDate] = useState(today)
  const [count, setCount] = useState("1")
  const [minutes, setMinutes] = useState("0")
  const [tipos, setTipos] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)

  const findByDate = (fecha: string) => records.find(record => recordDate(record) === fecha)
  const describe = ({ cantidad, minutos, tipos }: ValoresDia) => {
    const detalle = config.conMinutos ? formatMinutes(minutos) : tipoLabels(config, tipos).join(", ")
    return detalle ? `${formatCount(cantidad, config)} (${detalle})` : formatCount(cantidad, config)
  }
  /** Tipos en el orden del catálogo, para comparar y guardar siempre igual. */
  const sortTipos = (values: readonly string[]) => (config.tipos ?? []).map(tipo => tipo.value).filter(value => values.includes(value))

  const existingRecord = findByDate(date)
  const existing: ValoresDia | null = existingRecord
    ? { cantidad: existingRecord.cantidad, minutos: existingRecord.minutos ?? 0, tipos: existingRecord.tipos ?? [] }
    : null

  /** Al elegir una fecha, los campos parten de lo que ya hay ese día. */
  const selectDate = (fecha: string) => {
    setDate(fecha)
    const record = findByDate(fecha)
    setCount(String(record?.cantidad ?? 1))
    setMinutes(String(record?.minutos ?? 0))
    setTipos(record?.tipos ?? [])
    setError(null)
  }

  const reset = () => selectDate(today())

  /** `true` si guardó. */
  const save = async () => {
    if (!isValidDate(date)) {
      setError("Selecciona una fecha válida.")
      return false
    }

    const tiposOrdenados = sortTipos(tipos)
    if (config.tipos && tiposOrdenados.length === 0) {
      setError("Marca al menos un tipo.")
      return false
    }

    const cantidad = config.tipos ? tiposOrdenados.length : Number(count)
    if (!Number.isSafeInteger(cantidad) || cantidad < 1 || cantidad > MAX_CANTIDAD) {
      setError("La cantidad debe ser un entero mayor que cero.")
      return false
    }

    const minutos = config.conMinutos ? Number(minutes) : 0
    if (config.conMinutos && (!Number.isSafeInteger(minutos) || minutos < 0 || minutos > MAX_CANTIDAD)) {
      setError("Los minutos deben ser un entero mayor o igual a cero.")
      return false
    }

    const mismosTipos = sortTipos(existing?.tipos ?? []).join() === tiposOrdenados.join()
    if (existing && existing.cantidad === cantidad && existing.minutos === minutos && mismosTipos) {
      setError(`Ya hay ${describe(existing)} para esta fecha. ${config.tipos ? "Marca todos los tipos del día." : "Si hubo reincidencia, captura el nuevo total."}`)
      return false
    }

    if (existing) {
      const confirmed = await notify.confirm({
        title: "¿Actualizar registro del día?",
        description: `Ya hay ${describe(existing)} el ${date}. Confirma que el nuevo total sea ${describe({ cantidad, minutos, tipos: tiposOrdenados })}.`,
        confirmLabel: "Actualizar",
        tone: "warning",
      })
      if (!confirmed) return false
    }

    setError(null)
    const result = await guardar(numeroEmpleado, date, { cantidad, minutos, tipos: tiposOrdenados }, existing)
    if (!result.success) {
      setError(result.error)
      onFailed?.()
      return false
    }

    const [year, month, day] = date.split("-")
    onSaved?.({
      numero_empleado: numeroEmpleado, mes: `${year}-${month}`, dia: Number(day), cantidad,
      ...(config.conMinutos ? { minutos } : {}),
      ...(config.tipos ? { tipos: tiposOrdenados } : {}),
    })
    notify.success(existing ? "Registro actualizado" : textosRegistro(config).capturado)
    return true
  }

  return {
    config, saving, date, count, minutes, tipos, error, existing,
    selectDate, setCount, setMinutes, setTipos, setError, reset, save,
  }
}

export type CapturaPorDia = ReturnType<typeof useCapturaPorDia>
