"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useEffect, useState } from "react"
import { Combobox } from "@/components/ui/combobox"
import { buscarEmpleadosPorNumero, type EmpleadoEncontrado } from "@/lib/salud-ocupacional"
import { limpiarNumeroEmpleado, NUMERO_EMPLEADO_MAX } from "@/lib/validations/empleado"

const SEARCH_DELAY_MS = 250

export interface EmpleadoElegido {
  numero: string
  nombre: string
}

/**
 * Selector de colaborador que busca solo por número de empleado: se abre con el
 * buscador listo; flechas y Enter eligen sin usar el ratón.
 */
export function EmpleadoSelect({ id, value, onChange, invalid }: {
  id: string
  value: EmpleadoElegido | null
  onChange: (empleado: EmpleadoElegido) => void
  invalid?: boolean
}) {
  const [numero, setNumero] = useState("")
  const [resultados, setResultados] = useState<EmpleadoEncontrado[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)

  // El número marca "buscando" durante el render (y uno vacío limpia); el efecto solo busca.
  const digitos = numero.trim()
  const [buscadoPara, setBuscadoPara] = useState(digitos)
  if (buscadoPara !== digitos) {
    setBuscadoPara(digitos)
    if (digitos) setLoading(true)
    else { setResultados([]); setLoading(false); setError(false) }
  }

  useEffect(() => {
    if (!digitos) return
    let active = true
    const timer = window.setTimeout(() => {
      buscarEmpleadosPorNumero(digitos)
        .then(rows => { if (active) { setResultados(rows); setError(false) } })
        .catch(() => { if (active) { setResultados([]); setError(true) } })
        .finally(() => { if (active) setLoading(false) })
    }, SEARCH_DELAY_MS)
    return () => { active = false; window.clearTimeout(timer) }
  }, [digitos])

  const opciones = resultados.map(empleado => ({
    value: empleado.numero,
    label: `#${empleado.numero} · ${nombrePropio(empleado.nombre)}`,
    content: <><span className="tabular-nums text-muted-foreground">#{empleado.numero}</span> · {nombrePropio(empleado.nombre)}</>,
    description: nombrePropio(empleado.puesto) || nombrePropio(empleado.departamento) || undefined,
  }))

  return (
    <Combobox id={id} invalid={invalid} options={opciones} value={value?.numero ?? null}
      valueLabel={value && <><span className="tabular-nums text-muted-foreground">#{value.numero}</span> · {nombrePropio(value.nombre)}</>}
      onSelect={numeroElegido => {
        const empleado = resultados.find(r => r.numero === numeroElegido)
        if (empleado) onChange({ numero: empleado.numero, nombre: empleado.nombre })
      }}
      placeholder="Selecciona un colaborador" searchLabel="Número de empleado"
      inputMode="numeric" maxLength={NUMERO_EMPLEADO_MAX} normalizeQuery={limpiarNumeroEmpleado}
      onQueryChange={setNumero} idleLabel="Escribe el número de empleado."
      loading={loading} error={error ? "No se pudo buscar. Inténtalo de nuevo." : null} />
  )
}
