"use client"

import { useId, useState } from "react"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PersonNameInput } from "@/components/ui/employee-inputs"
import { Label } from "@/components/ui/label"
import { SearchInput } from "@/components/ui/search-input"
import { EmployeeLine } from "@/components/content/desempeno/evaluator-people"
import { searchEmployees, type AssignableEmployee } from "@/lib/desempeno/evaluator-assignments"
import type { Persona } from "@/lib/catalogos/administrar"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { notify } from "@/lib/notify"

const LIST = "divide-y rounded-md border"
const ROW = "flex min-h-(--control-height) items-center justify-between gap-3 px-3 py-1.5"
const NOTE = "rounded-md border border-dashed px-3 py-4 text-center text-body-md text-muted-foreground"

/**
 * Agrega a una persona: se busca en Plantilla (se liga por número) o, si es de otra planta, se
 * escribe su nombre. `ocupados` son los números ya agregados.
 */
export function PersonaPicker({ etiqueta, ocupados, disabled, onAgregar }: {
  /** "jefe" o "evaluador": nombra la búsqueda para lectores de pantalla. */
  etiqueta: string
  ocupados: ReadonlySet<string>
  disabled?: boolean
  onAgregar: (persona: Persona, empleado?: AssignableEmployee) => Promise<boolean>
}) {
  const nombreId = useId()
  const [query, setQuery] = useState("")
  const [buscado, setBuscado] = useState("")
  const [buscando, setBuscando] = useState(false)
  const [resultados, setResultados] = useState<AssignableEmployee[]>([])
  const [nombre, setNombre] = useState("")
  const [agregando, setAgregando] = useState(false)

  const buscar = async (term: string) => {
    const limpio = term.trim()
    setBuscado(limpio)
    if (limpio.length < 2) { setResultados([]); return }
    setBuscando(true)
    try {
      const encontrados = await searchEmployees(limpio)
      setResultados(encontrados)
    } catch (err) {
      notify.error(describeSupabaseError(err, "No se pudo buscar"))
    } finally {
      setBuscando(false)
    }
  }

  const agregar = async (persona: Persona, empleado?: AssignableEmployee) => {
    setAgregando(true)
    const ok = await onAgregar(persona, empleado)
    setAgregando(false)
    return ok
  }

  const agregarPorNombre = async () => {
    const limpio = nombre.trim()
    if (!limpio) return
    if (await agregar({ numero_empleado: null, nombre: limpio.toLocaleUpperCase("es-MX") })) setNombre("")
  }

  const bloqueado = disabled || agregando

  return (
    <div className="space-y-3">
      <SearchInput label={`Buscar ${etiqueta} en Plantilla`} placeholder="Buscar por número o nombre" value={query}
        onValueChange={setQuery} onSearch={term => void buscar(term)} loading={buscando} />

      {buscado.length >= 2 && !buscando && (
        resultados.length === 0
          ? <p className={NOTE}>Sin coincidencias en Plantilla</p>
          : <ul aria-label="Resultados de búsqueda" className={`${LIST} max-h-64 overflow-y-auto`}>
              {resultados.map(empleado => {
                const agregado = ocupados.has(empleado.numero)
                return (
                  <li key={empleado.numero} className={ROW}>
                    <EmployeeLine nombre={empleado.nombre} numero={empleado.numero} detalle={empleado.puesto || empleado.departamento} />
                    <Button type="button" size="sm" variant="outline" disabled={agregado || bloqueado}
                      onClick={() => void agregar({ numero_empleado: empleado.numero, nombre: null }, empleado)}>
                      {!agregado && <Plus aria-hidden="true" />}
                      {agregado ? "Agregado" : "Agregar"}
                    </Button>
                  </li>
                )
              })}
            </ul>
      )}

      {/* Personal de otra planta: no está en Plantilla, se guarda por nombre. */}
      <div className="space-y-2">
        <Label htmlFor={nombreId}>¿No está en Plantilla? Escribe su nombre</Label>
        <div className="flex gap-2">
          <PersonNameInput id={nombreId} value={nombre} onValueChange={setNombre} placeholder="Apellidos y nombre"
            onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); void agregarPorNombre() } }} />
          <Button type="button" variant="outline" className="shrink-0" disabled={bloqueado || !nombre.trim()} onClick={() => void agregarPorNombre()}>
            <Plus aria-hidden="true" />Agregar
          </Button>
        </div>
      </div>
    </div>
  )
}
