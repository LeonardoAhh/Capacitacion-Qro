"use client"

import { useEffect, useState } from "react"
import { Combobox } from "@/components/ui/combobox"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { compareNumericText, lockersDisponibles } from "./lockers-data"

/**
 * Lockers libres del departamento (cada uno numera los suyos), leídos al activarse o al cambiar de
 * departamento: alguien pudo asignar o liberar lockers. `actualizar` ajusta la lista tras dar o
 * soltar uno sin volver a leerla.
 */
export function useLockersDisponibles(activo: boolean, departamento: string | null) {
  // La lista recuerda de qué departamento es: al cambiar, se ve cargando hasta leer la nueva.
  const [leida, setLeida] = useState<{ departamento: string | null; lista: string[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const disponibles = leida && leida.departamento === departamento ? leida.lista : null

  useEffect(() => {
    if (!activo) return
    let vigente = true
    lockersDisponibles(departamento)
      .then(lista => { if (vigente) { setLeida({ departamento, lista }); setError(null) } })
      .catch(err => { if (vigente) setError(describeSupabaseError(err, "No se pudieron cargar los lockers")) })
    return () => { vigente = false }
  }, [activo, departamento])

  /** Quita el que se dio y, si se soltó otro, lo regresa a la lista. */
  const actualizar = (dado: string, soltado?: string | null) => setLeida(actual => actual && {
    ...actual,
    lista: [...actual.lista.filter(n => n !== dado), ...(soltado && soltado !== dado ? [soltado] : [])].sort(compareNumericText),
  })

  return { disponibles, error, actualizar }
}

/** Selector de locker con buscador: el actual del empleado (si tiene) y los libres de su departamento. */
export function LockerCombobox({ id, value, disponibles, error, onSelect, invalid, modal, disabled }: {
  id: string
  value: string | null
  disponibles: string[] | null
  error: string | null
  onSelect: (numero: string) => void
  invalid?: boolean
  /** Dentro de un Dialog: bloquea el fondo mientras la lista está abierta. */
  modal?: boolean
  disabled?: boolean
}) {
  const numeros = value && disponibles && !disponibles.includes(value) ? [value, ...disponibles] : disponibles ?? []
  return (
    <Combobox id={id} modal={modal} disabled={disabled} options={numeros.map(n => ({ value: n, label: n }))}
      value={value} onSelect={onSelect} invalid={invalid}
      placeholder="Selecciona" searchLabel="Buscar locker" searchPlaceholder="Número" inputMode="numeric"
      normalizeQuery={q => q.replace(/\D/g, "")} loading={!disponibles && !error} error={error}
      emptyLabel={numeros.length ? "Ese locker no está disponible." : "Su departamento no tiene lockers libres. Regístralos en Lockers y Uniformes."} />
  )
}
