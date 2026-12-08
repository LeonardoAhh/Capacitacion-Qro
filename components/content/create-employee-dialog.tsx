"use client"

import { useState } from "react"
import { EmployeeNumberInput } from "@/components/ui/employee-inputs"
import { Label } from "@/components/ui/label"
import { ModalViews } from "@/components/ui/modal-views"
import { ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { fechasDeIngreso } from "@/lib/hooks/useNuevoIngreso"
import type { NuevoIngreso } from "@/lib/hooks"
import { hoyISO } from "@/lib/fechas"
import { notify } from "@/lib/notify"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { numeroEmpleadoEnUso } from "@/lib/validations/numero-empleado-en-uso"
import { EmployeeEditFields, emptyEmployeeForm, missingEmployeeFields, type EditEmployeeForm } from "./employee-edit-fields"

export interface CreateEmployeeDialogProps {
  open: boolean
  saving: boolean
  onClose: () => void
  /** Guarda en Plantilla y crea su seguimiento de ingreso; `true` si se registró. */
  onCreate: (data: Omit<NuevoIngreso, 'id' | 'created_at' | 'updated_at'>) => Promise<boolean>
}

/**
 * Alta de empleado con los mismos campos y ancho que su ficha (EmployeeEditFields, `md`); además
 * pide el número. Al no existir aún el registro, guarda con Guardar en lugar de autoguardado.
 * Si el número ya está en Plantilla, la confirmación entra deslizándose en el mismo modal
 * (como Eliminar en la ficha), sin abrir otro.
 * Tras guardar, el modal sigue abierto para capturar al siguiente: se limpia todo salvo la fecha de
 * ingreso (un grupo suele entrar el mismo día) y el foco vuelve al número. Se cierra a mano.
 */
export function CreateEmployeeDialog({ open, saving, onClose, onCreate }: CreateEmployeeDialogProps) {
  const [numero, setNumero] = useState("")
  const [form, setForm] = useState<EditEmployeeForm>(() => emptyEmployeeForm(hoyISO()))
  const [checking, setChecking] = useState(false)
  // Número repetido: el campo queda marcado hasta que se cambie.
  const [numeroRepetido, setNumeroRepetido] = useState(false)
  // Nombre de quien ya tiene el número en Plantilla: con valor, se muestra la confirmación.
  const [enPlantilla, setEnPlantilla] = useState<string | null>(null)
  // Con al menos un alta en esta apertura, el botón secundario dice Cerrar en lugar de Cancelar.
  const [registrados, setRegistrados] = useState(0)

  // Cada apertura empieza en blanco, con el ingreso en hoy.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setNumero("")
      setForm(emptyEmployeeForm(hoyISO()))
      setNumeroRepetido(false)
      setEnPlantilla(null)
      setRegistrados(0)
    }
  }

  const volverAlFormulario = () => {
    setEnPlantilla(null)
    setNumeroRepetido(true)
  }

  const handleCreate = async () => {
    const faltan = [...(numero.trim() ? [] : ["el número de empleado"]), ...missingEmployeeFields(form)]
    if (faltan.length) { notify.error(`Falta ${faltan[0]}`); return }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) { notify.error("El correo no es válido"); return }

    setChecking(true)
    let ocupadoEnPlantilla: string | null = null
    try {
      const ocupadoPor = await numeroEmpleadoEnUso('nuevo_ingreso', numero.trim())
      if (ocupadoPor) {
        setNumeroRepetido(true)
        notify.error(`El número ${numero.trim()} ya está registrado`, { description: ocupadoPor })
        return
      }
      ocupadoEnPlantilla = await numeroEmpleadoEnUso('employees', numero.trim())
    } catch (error) {
      notify.error(describeSupabaseError(error, 'No se pudo revisar el número'))
      return
    } finally {
      setChecking(false)
    }

    // Ya en Plantilla: el alta solo agregaría su seguimiento y le pediría las evaluaciones de
    // nuevo ingreso. Se confirma para no hacerlo por error con un número equivocado.
    if (ocupadoEnPlantilla) {
      setEnPlantilla(ocupadoEnPlantilla)
      return
    }
    await registrar()
  }

  const registrar = async () => {
    const fi = form.fecha_ingreso
    const registrado = await onCreate({
      numero: numero.trim(),
      nombre: form.nombre.trim().toLocaleUpperCase("es-MX"),
      puesto: form.puesto || null,
      departamento: form.departamento || null,
      area: form.area || null,
      turno: form.turno || null,
      fecha_ingreso: fi,
      curp: null,
      escolaridad: null,
      jefe_area: form.jefe_directo || null,
      ...fechasDeIngreso(fi, form.departamento),
      eval_1_calificacion: null,
      eval_2_calificacion: null,
      eval_3_calificacion: null,
      tipo_contrato: 'A prueba',
      rg_rec_048: 'Pendiente',
      fecha_nacimiento: form.fecha_nacimiento || null,
      email: form.email.trim() || null,
      cumple_enviado_year: null,
    })
    if (!registrado) return
    setRegistrados(total => total + 1)
    setNumero("")
    setForm(emptyEmployeeForm(fi))
    setNumeroRepetido(false)
    setEnPlantilla(null)
    requestAnimationFrame(() => document.getElementById("nuevo-empleado-numero")?.focus())
  }

  return (
    <ResponsiveShell open={open} onClose={onClose} size="md" title="Nuevo empleado">
      <ModalHeader title={enPlantilla ? "Ya está en Plantilla" : "Nuevo empleado"} onClose={onClose} />

      <ModalViews view={enPlantilla ? "confirmar" : "formulario"} direction={enPlantilla ? 1 : -1} focusOnEnter={Boolean(enPlantilla)}>
        {enPlantilla ? (
          <p className="text-body-md text-muted-foreground">
            El número <span className="tabular-nums text-foreground">{numero.trim()}</span> es de{" "}
            <span className="text-foreground">{enPlantilla}</span>. Si continúas, se registra como nuevo ingreso y se le
            piden sus evaluaciones de desempeño de nuevo ingreso.
          </p>
        ) : (
          <EmployeeEditFields
            form={form}
            onChange={setForm}
            required
            showJefe={false}
            numberField={
              <div className="min-w-0 space-y-2">
                <Label htmlFor="nuevo-empleado-numero">
                  Número de empleado<span aria-hidden="true" className="text-destructive"> *</span><span className="sr-only"> (obligatorio)</span>
                </Label>
                <EmployeeNumberInput id="nuevo-empleado-numero" required aria-invalid={numeroRepetido || undefined} value={numero}
                  onValueChange={value => { setNumero(value); setNumeroRepetido(false) }} />
              </div>
            }
          />
        )}
      </ModalViews>

      {enPlantilla ? (
        <ModalFooter
          onCancel={volverAlFormulario}
          cancelLabel="Atrás"
          onConfirm={() => void registrar()}
          confirmLabel="Registrar como nuevo ingreso"
          saving={saving}
        />
      ) : (
        <ModalFooter
          onCancel={onClose}
          cancelLabel={registrados ? "Cerrar" : undefined}
          onConfirm={handleCreate}
          saving={saving || checking}
          confirmDisabled={!numero.trim() || !form.nombre.trim()}
        />
      )}
    </ResponsiveShell>
  )
}
