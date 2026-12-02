"use client"

import { useState } from "react"
import { RecordDialog } from "@/components/ui/record-dialog"
import { SaveStatus } from "@/components/ui/save-status"
import { formatDate, type Employee, type NuevoIngreso } from "@/lib/hooks"
import { combineAutosaveStatus, useAutosave } from "@/lib/hooks/useAutosave"
import { EmployeeEditFields, employeeToForm, type EditEmployeeForm } from "./employee-edit-fields"
import { CalendarCheck } from "lucide-react"
import { SeguimientoIngresoFields, type SeguimientoValue } from "./plantilla/seguimiento-ingreso-fields"

function Field({ label, value, wide }: { label: string; value: string | null | undefined; wide?: boolean }) {
  return (
    <div className={wide ? "min-w-0 sm:col-span-2" : "min-w-0"}>
      <dt className="text-body-sm text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 break-words text-label-sm text-foreground">{value || "—"}</dd>
    </div>
  )
}

const seguimientoDe = (ingreso: NuevoIngreso | null | undefined): SeguimientoValue | null =>
  ingreso ? { tipo_contrato: ingreso.tipo_contrato, rg_rec_048: ingreso.rg_rec_048 } : null

/**
 * Ficha del empleado (RecordDialog): ver, editar, seguimiento y eliminar en un solo modal. Quien edita cambia los campos directamente y se
 * guardan solos tras una pausa; quien solo consulta ve los datos. Si es nuevo ingreso, debajo va
 * su seguimiento, que también se guarda solo. Borrar elimina de verdad tras escribir ELIMINAR.
 */
export function EmployeeRecordDialog({ employee, ingreso, open, canEdit, onClose, onSave, onSaveSeguimiento, onDelete }: {
  employee: Employee | null
  /** Registro de seguimiento si el empleado es nuevo ingreso. */
  ingreso?: NuevoIngreso | null
  open: boolean
  canEdit: boolean
  onClose: () => void
  /** Guardan sin notificación de éxito; el estado se ve en el encabezado. */
  onSave: (employee: Employee, form: EditEmployeeForm) => Promise<boolean>
  onSaveSeguimiento: (ingreso: NuevoIngreso, value: SeguimientoValue) => Promise<boolean>
  /** Elimina al empleado; devuelve false si falló (y ya avisó el error). */
  onDelete: (employee: Employee) => Promise<boolean>
}) {
  const [form, setForm] = useState<EditEmployeeForm | null>(() => employee && employeeToForm(employee))
  const [seguimiento, setSeguimiento] = useState<SeguimientoValue | null>(() => seguimientoDe(ingreso))
  const [missingName, setMissingName] = useState(false)
  const autosave = useAutosave<{ employee: Employee; form: EditEmployeeForm }>(
    ({ employee: target, form: value }) => onSave(target, value),
  )
  const autosaveSeguimiento = useAutosave<{ ingreso: NuevoIngreso; value: SeguimientoValue }>(
    ({ ingreso: target, value }) => onSaveSeguimiento(target, value),
  )

  // Cada apertura parte de los datos actuales del empleado y de su seguimiento.
  const [openedFor, setOpenedFor] = useState<string | null>(open ? employee?.id ?? null : null)
  const currentKey = open ? employee?.id ?? null : null
  if (currentKey !== openedFor) {
    setOpenedFor(currentKey)
    if (open && employee) {
      setForm(employeeToForm(employee))
      setSeguimiento(seguimientoDe(ingreso))
      setMissingName(false)
      autosave.reset()
      autosaveSeguimiento.reset()
    }
  }

  if (!employee) return null

  const change = (next: EditEmployeeForm) => {
    setForm(next)
    const sinNombre = !next.nombre.trim()
    setMissingName(sinNombre)
    // Sin nombre no se guarda: el campo es obligatorio.
    if (sinNombre) autosave.reset()
    else autosave.schedule({ employee, form: next })
  }

  const changeSeguimiento = (next: SeguimientoValue) => {
    if (!ingreso) return
    setSeguimiento(next)
    autosaveSeguimiento.schedule({ ingreso, value: next })
  }

  const close = () => {
    // Lo pendiente se guarda al cerrar, sin esperar la pausa.
    void autosave.flush()
    void autosaveSeguimiento.flush()
    onClose()
  }

  const status = missingName ? "error" : combineAutosaveStatus(autosave.status, autosaveSeguimiento.status)

  return (
    <RecordDialog
      open={open}
      onClose={close}
      title={employee.numero ? `Empleado ${employee.numero}` : "Empleado"}
      status={canEdit ? <SaveStatus status={status} error={missingName ? "Falta el nombre" : undefined} /> : undefined}
      detail={canEdit && form ? (
        <EmployeeEditFields form={form} onChange={change} />
      ) : (
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Nombre completo" value={employee.nombre} wide />
          <Field label="Departamento" value={employee.departamento} />
          <Field label="Área" value={employee.area} />
          <Field label="Puesto" value={employee.puesto} />
          <Field label="Turno" value={employee.turno} />
          <Field label="Jefe directo" value={employee.jefe_directo} />
          <Field label="Fecha de ingreso" value={employee.fecha_ingreso ? formatDate(employee.fecha_ingreso) : null} />
        </dl>
      )}
      sections={ingreso && seguimiento ? [{
        id: "seguimiento",
        title: "Seguimiento de ingreso",
        label: "Seguimiento",
        icon: <CalendarCheck aria-hidden="true" />,
        content: <SeguimientoIngresoFields record={ingreso} value={seguimiento} readOnly={!canEdit} onChange={changeSeguimiento} />,
      }] : undefined}
      remove={canEdit ? {
        title: "¿Eliminar empleado?",
        // El número es lo que identifica al empleado en la ficha (y es corto); el nombre solo si no tiene número.
        description: <p>Se eliminará {employee.numero ? `al empleado ${employee.numero}` : `a ${employee.nombre}`}{ingreso ? " con su seguimiento de ingreso" : ""}. No se puede deshacer.</p>,
        confirmText: "ELIMINAR",
        onConfirm: () => {
          // Lo que faltaba guardar ya no aplica: el empleado se va.
          autosave.reset()
          autosaveSeguimiento.reset()
          return onDelete(employee)
        },
      } : undefined}
    />
  )
}
