"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useId, useMemo, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { ModalBody, ModalFooter } from "@/components/ui/responsive-shell"
import { FichaLateral } from "@/components/content/ficha-lateral"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import { SearchInput } from "@/components/ui/search-input"
import type { EmployeePending } from "@/lib/hooks/usePendingEvals"
import { etiquetaTurno, SEARCH_MAX_LENGTH, tieneVencida, type ShareTopic } from "@/lib/ingresos/share-messages"

interface IngresosEmployeeSelectionDialogProps {
  open: boolean
  employees: EmployeePending[]
  selectedIds: Set<string>
  topic: ShareTopic
  onClose: () => void
  onApply: (ids: Set<string>) => void
}

function coincide(employee: EmployeePending, query: string) {
  return employee.nombre.toLocaleLowerCase("es-MX").includes(query) || Boolean(employee.numero?.includes(query))
}

/** Elegir a quién incluir, en la ficha junto al mensaje. Los cambios se aplican solo al confirmar. */
export function IngresosEmployeeSelectionDialog({
  open, employees, selectedIds, topic, onClose, onApply,
}: IngresosEmployeeSelectionDialogProps) {
  const [draftIds, setDraftIds] = useState(() => new Set(selectedIds))
  const [query, setQuery] = useState("")
  // Cada apertura parte de la selección vigente.
  useAlCambiar(open, abierto => {
    if (!abierto) return
    setDraftIds(new Set(selectedIds))
    setQuery("")
  })
  const allId = useId()

  const visibles = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("es-MX")
    return normalized ? employees.filter(employee => coincide(employee, normalized)) : employees
  }, [employees, query])
  const seleccionadosVisibles = visibles.filter(employee => draftIds.has(employee.dbId)).length
  const todos = visibles.length > 0 && seleccionadosVisibles === visibles.length

  function toggle(id: string) {
    setDraftIds(current => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  // Marca o desmarca solo lo que la búsqueda deja visible.
  function toggleVisibles() {
    setDraftIds(current => {
      const next = new Set(current)
      for (const employee of visibles) {
        if (todos) next.delete(employee.dbId)
        else next.add(employee.dbId)
      }
      return next
    })
  }

  return (
    <FichaLateral open={open} titulo="Seleccionar empleados" onClose={onClose}>

      {/* Búsqueda y "Todos" fijos sobre la lista, con el mismo margen lateral que el cuerpo. */}
      <div className="grid shrink-0 gap-2 border-b border-border px-(--card-padding) py-3">
        <SearchInput label="Buscar empleado" placeholder="Buscar por nombre o número" autoComplete="off"
          value={query} maxLength={SEARCH_MAX_LENGTH} onValueChange={setQuery} />
        <label htmlFor={allId} className="flex min-h-(--control-height) cursor-pointer items-center gap-3 rounded-md px-2 text-label-sm text-foreground hover:bg-row-hover">
          <Checkbox id={allId} checked={todos ? true : seleccionadosVisibles > 0 ? "indeterminate" : false}
            onCheckedChange={toggleVisibles} disabled={!visibles.length} />
          {query.trim() ? "Todos los resultados" : "Todos"}
          <span className="ml-auto text-body-sm font-normal text-muted-foreground">
            {seleccionadosVisibles} de {visibles.length}
          </span>
        </label>
      </div>

      <ModalBody bodyClassName="py-2">
        {visibles.length ? (
          <ul aria-label="Empleados" className="grid">
            {visibles.map(employee => {
              const id = `share-emp-${employee.dbId}`
              const meta = [employee.departamento, employee.turno ? etiquetaTurno(employee.turno) : null].filter(Boolean).join(" · ")
              return (
                <li key={employee.dbId}>
                  <label htmlFor={id} className="flex min-h-(--control-height) cursor-pointer items-center gap-3 rounded-md px-2 py-2 hover:bg-row-hover">
                    <Checkbox id={id} checked={draftIds.has(employee.dbId)} onCheckedChange={() => toggle(employee.dbId)} />
                    <span className="grid min-w-0 flex-1">
                      <span className="truncate text-label-sm text-foreground">
                        {nombrePropio(employee.nombre)}
                        {employee.numero && <span className="font-normal text-muted-foreground"> #{employee.numero}</span>}
                      </span>
                      {meta && <span className="truncate text-body-sm text-muted-foreground">{meta}</span>}
                    </span>
                    {tieneVencida(employee, topic) && <Badge variant="destructive" size="sm" className="shrink-0">Vencida</Badge>}
                  </label>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="py-6 text-center text-body-sm text-muted-foreground">Sin resultados.</p>
        )}
      </ModalBody>

      <ModalFooter onCancel={onClose} onConfirm={() => onApply(draftIds)} confirmLabel="Aplicar" />
    </FichaLateral>
  )
}
