"use client"

import { useState } from "react"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { YearChoice } from "@/components/ui/year-choice"
import type { DncDepartment } from "@/lib/dnc"
import { useDatosPorAnio } from "@/lib/hooks/useDatosPorAnio"
import { describeSupabaseError } from "@/lib/supabase/errors"

interface DncCreateDialogProps {
  anios: number[]
  anioInicial: number
  departamentos: DncDepartment[]
  /** Departamentos que ya tienen reporte en el año elegido. */
  cargarOcupados: (anio: number) => Promise<string[]>
  onClose: () => void
  onCreate: (anio: number, departmentId: string) => Promise<void>
}

export function DncCreateDialog({ anios, anioInicial, departamentos, cargarOcupados, onClose, onCreate }: DncCreateDialogProps) {
  const [anio, setAnio] = useState(anioInicial)
  const ocupados = useDatosPorAnio(anio, cargarOcupados, "No se pudieron cargar los departamentos")
  const [departmentId, setDepartmentId] = useState("")
  const [saving, setSaving] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const listo = ocupados.datos !== null
  const disponibles = departamentos.filter(departamento => ocupados.datos?.includes(departamento.id) === false)
  const error = ocupados.error ?? submitError

  function elegirAnio(valor: number) {
    setAnio(valor)
    setDepartmentId("")
    setSubmitError(null)
  }

  async function handleCreate() {
    if (!departmentId) {
      setSubmitError("Selecciona un departamento.")
      return
    }
    setSaving(true)
    setSubmitError(null)
    try {
      await onCreate(anio, departmentId)
    } catch (cause) {
      setSubmitError(describeSupabaseError(cause, "No se pudo crear el reporte"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <ResponsiveShell open onClose={onClose} size="sm" title="Crear DNC" description={`Reporte anual ${anio}`}>
      <ModalHeader title="Crear DNC" subtitle={`Año ${anio}`} onClose={onClose} />
      <ModalBody className="grid gap-4">
        <YearChoice id="dnc-anio-nuevo" years={anios} value={anio} onChange={elegirAnio} />
        <div className="grid gap-2">
          <Label htmlFor="dnc-departamento-nuevo">Departamento</Label>
          <Select value={departmentId} onValueChange={setDepartmentId} disabled={!listo || disponibles.length === 0}>
            <SelectTrigger id="dnc-departamento-nuevo">
              <SelectValue placeholder={!listo
                ? "Cargando departamentos"
                : disponibles.length ? "Falta el departamento" : `Todos tienen DNC en ${anio}`} />
            </SelectTrigger>
            <SelectContent matchTriggerWidth>
              {disponibles.map(departamento => (
                <SelectItem key={departamento.id} value={departamento.id}>{departamento.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {error && <p role="alert" className="text-body-sm text-destructive">{error}</p>}
      </ModalBody>
      <ModalFooter onCancel={onClose} onConfirm={handleCreate} confirmLabel="Crear reporte" saving={saving} />
    </ResponsiveShell>
  )
}
