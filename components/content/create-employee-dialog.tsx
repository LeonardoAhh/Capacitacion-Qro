"use client"

import { useState } from "react"
import { EmployeeNumberInput } from "@/components/ui/employee-inputs"
import { InlineError } from "@/components/ui/alert"
import { Field } from "@/components/ui/field"
import { ModalViews } from "@/components/ui/modal-views"
import { ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { FichaLateral } from "@/components/content/ficha-lateral"
import { fechasDeIngreso } from "@/lib/hooks/useNuevoIngreso"
import type { NuevoIngreso } from "@/lib/hooks"
import { hoyISO } from "@/lib/fechas"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { numeroEmpleadoEnUso } from "@/lib/validations/numero-empleado-en-uso"
import { ocupanteDeLocker } from "@/components/content/ehs-lockers/lockers-data"
import { LockerCombobox, useLockersDisponibles } from "@/components/content/ehs-lockers/locker-combobox"
import { motivoSinZona, usaLocker, zonaLocker } from "@/lib/lockers-zonas"
import type { TallasEmpleado } from "@/lib/hooks/useNuevoIngreso"
import { EmployeeEditFields, emptyEmployeeForm, faltaEnPaso, PASOS_EMPLEADO, transporteDe, type EditEmployeeForm, type PasoEmpleado } from "./employee-edit-fields"
import type { DatosSoloPlantilla } from "@/lib/hooks/useCapacitacion"

export interface CreateEmployeeDialogProps {
  open: boolean
  saving: boolean
  onClose: () => void
  /** Guarda en Plantilla y crea su seguimiento de ingreso; `true` si se registró. */
  /** `transporte` (género y ruta) solo va a Plantilla (el seguimiento de ingreso no lo guarda). */
  onCreate: (data: Omit<NuevoIngreso, 'id' | 'created_at' | 'updated_at'>, transporte: DatosSoloPlantilla, tallas: TallasEmpleado) => Promise<boolean>
  /** En la ficha junto a la tabla de Plantilla (FichaLateral) en lugar del modal. */
  enFicha?: boolean
}

/**
 * Alta de empleado en tres pasos (datos personales, puesto y transporte), con los mismos campos y
 * ancho que su ficha (EmployeeEditFields, `md`); además pide el número. Cada paso se valida al
 * continuar y se guarda con Guardar en el último. El número se revisa al terminar el primero: si
 * ya está en Plantilla, la confirmación entra deslizándose en el mismo modal antes de seguir.
 * Tras guardar, el modal vuelve al primer paso para capturar al siguiente: se limpia todo salvo la
 * fecha de ingreso (un grupo suele entrar el mismo día) y el foco vuelve al número. Se cierra a mano.
 */
export function CreateEmployeeDialog({ open, saving, onClose, onCreate, enFicha = false }: CreateEmployeeDialogProps) {
  const [numero, setNumero] = useState("")
  // Locker que se le entrega (RG-REC-039): obligatorio si su departamento usa locker, de los libres de su zona.
  const [locker, setLocker] = useState("")
  const [lockerOcupado, setLockerOcupado] = useState(false)
  const [form, setForm] = useState<EditEmployeeForm>(() => emptyEmployeeForm(hoyISO()))
  // Solo los de su zona (género del paso 1 y departamento del paso 2): al cambiarla, la lista se vuelve a leer y el elegido se borra.
  const conLocker = usaLocker(form.departamento)
  const zona = zonaLocker(form.departamento, form.genero)
  const lockers = useLockersDisponibles(open, zona)
  const [paso, setPaso] = useState<PasoEmpleado>(1)
  // 1: avanza (entra desde la derecha); -1: regresa.
  const [direccion, setDireccion] = useState(1)
  const [error, setError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  // Número repetido: el campo queda marcado hasta que se cambie.
  const [numeroRepetido, setNumeroRepetido] = useState(false)
  // Nombre de quien ya tiene el número en Plantilla: con valor, se muestra la confirmación.
  const [enPlantilla, setEnPlantilla] = useState<string | null>(null)
  // Con al menos un alta en esta apertura, el botón secundario dice Cerrar en lugar de Cancelar.
  const [registrados, setRegistrados] = useState(0)

  // Cada apertura empieza en blanco, en el primer paso y con el ingreso en hoy.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setNumero("")
      setLocker("")
      setLockerOcupado(false)
      setForm(emptyEmployeeForm(hoyISO()))
      setPaso(1)
      setError(null)
      setNumeroRepetido(false)
      setEnPlantilla(null)
      setRegistrados(0)
    }
  }

  const irA = (siguiente: PasoEmpleado) => {
    setError(null)
    setDireccion(siguiente > paso ? 1 : -1)
    setPaso(siguiente)
  }

  const cambiar = (siguiente: EditEmployeeForm) => {
    if (zonaLocker(siguiente.departamento, siguiente.genero) !== zona) setLocker("")
    setForm(siguiente)
    setError(null)
  }

  /** Paso 1: datos completos y número libre; si ya está en Plantilla, pide confirmar. */
  const continuarDatos = async () => {
    const falta = !numero.trim() ? "Falta el número de empleado" : faltaEnPaso(form, 1)
    if (falta) { setError(falta); return }
    setChecking(true)
    try {
      const ocupadoPor = await numeroEmpleadoEnUso('nuevo_ingreso', numero.trim())
      if (ocupadoPor) {
        setNumeroRepetido(true)
        setError(`El número ${numero.trim()} ya está registrado: ${ocupadoPor}`)
        return
      }
      const ocupadoEnPlantilla = await numeroEmpleadoEnUso('employees', numero.trim())
      if (ocupadoEnPlantilla) {
        setDireccion(1)
        setEnPlantilla(ocupadoEnPlantilla)
        return
      }
      irA(2)
    } catch (err) {
      setError(describeSupabaseError(err, 'No se pudo revisar el número'))
    } finally {
      setChecking(false)
    }
  }

  const continuarPuesto = () => {
    const falta = faltaEnPaso(form, 2)
    if (falta) { setError(falta); return }
    irA(3)
  }

  const continuarTransporte = () => {
    const falta = faltaEnPaso(form, 3)
    if (falta) { setError(falta); return }
    irA(4)
  }

  const guardar = async () => {
    const falta = faltaEnPaso(form, 4)
    if (falta) { setError(falta); return }
    if (conLocker) {
      if (!zona) { setError(motivoSinZona(form.departamento, form.genero)); return }
      if (!locker) { setLockerOcupado(true); setError("Falta el locker"); return }
      // Se revisa otra vez al guardar: otra persona pudo asignarlo mientras se capturaba.
      setChecking(true)
      try {
        const ocupante = await ocupanteDeLocker(zona, locker)
        if (ocupante && ocupante.numero !== numero.trim()) {
          setLockerOcupado(true)
          lockers.actualizar(locker)
          setError(`El locker ${locker} ya es de ${ocupante.nombre}; elige otro`)
          return
        }
      } catch (err) {
        setError(describeSupabaseError(err, 'No se pudo revisar el locker'))
        return
      } finally {
        setChecking(false)
      }
    }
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
      reclutador_id: form.reclutador_id || null,
      cumple_enviado_year: null,
    }, { ...transporteDe(form), genero: form.genero || null }, { talla_playera: form.talla_playera, talla_calzado: form.talla_calzado, genero: form.corte || null, locker: conLocker ? locker : null })
    if (!registrado) return
    setRegistrados(total => total + 1)
    setNumero("")
    // El que se acaba de dar ya no está disponible para el siguiente.
    lockers.actualizar(locker)
    setLocker("")
    setForm(emptyEmployeeForm(fi))
    setNumeroRepetido(false)
    setDireccion(-1)
    setPaso(1)
    requestAnimationFrame(() => document.getElementById("nuevo-empleado-numero")?.focus())
  }

  const titulo = enPlantilla ? "Ya está en Plantilla" : "Nuevo empleado"
  const contenido = (
    <>
      <ModalViews view={enPlantilla ? "confirmar" : `paso-${paso}`} direction={direccion} focusOnEnter={Boolean(enPlantilla)}>
        {enPlantilla ? (
          <p className="text-body-md text-muted-foreground">
            El número <span className="text-foreground">{numero.trim()}</span> es de{" "}
            <span className="text-foreground">{enPlantilla}</span>. Si continúas, se registra como nuevo ingreso y se le
            piden sus evaluaciones de desempeño de nuevo ingreso.
          </p>
        ) : (
          <div className="grid gap-4">
            <EmployeeEditFields
              form={form}
              onChange={cambiar}
              paso={paso}
              required
              showJefe={false}
              numberField={
                <Field label="Número de empleado" required>
                  <EmployeeNumberInput id="nuevo-empleado-numero" required aria-invalid={numeroRepetido || undefined} value={numero}
                    onValueChange={value => { setNumero(value); setNumeroRepetido(false); setError(null) }} />
                </Field>
              }
              lockerField={conLocker && (
                <Field label="Locker" id="nuevo-empleado-locker" required hint={zona ? `Zona ${zona}` : "Elige su género en Datos personales para ver los lockers de su zona."}>
                  <LockerCombobox id="nuevo-empleado-locker" modal={!enFicha} value={locker || null} disabled={!zona}
                    disponibles={lockers.disponibles} error={lockers.error} invalid={lockerOcupado}
                    onSelect={elegido => { setLocker(elegido); setLockerOcupado(false); setError(null) }} />
                </Field>
              )}
            />
            <InlineError>{error}</InlineError>
          </div>
        )}
      </ModalViews>

      {enPlantilla ? (
        <ModalFooter
          onCancel={() => { setDireccion(-1); setEnPlantilla(null); setNumeroRepetido(true) }}
          cancelLabel="Atrás"
          onConfirm={() => { setEnPlantilla(null); irA(2) }}
          confirmLabel="Continuar"
        />
      ) : (
        <ModalFooter
          onCancel={paso === 1 ? onClose : () => irA((paso - 1) as PasoEmpleado)}
          cancelLabel={paso > 1 ? "Atrás" : registrados ? "Cerrar" : undefined}
          onConfirm={paso === 1 ? () => void continuarDatos() : paso === 2 ? continuarPuesto : paso === 3 ? continuarTransporte : () => void guardar()}
          confirmLabel={paso === 4 ? "Guardar" : "Continuar"}
          saving={paso === 4 ? saving || checking : checking}
        />
      )}
    </>
  )

  if (enFicha) {
    return (
      <FichaLateral open={open} titulo={titulo} onClose={onClose}
        aside={enPlantilla ? undefined : <span className="shrink-0 text-body-sm text-muted-foreground" aria-live="polite">Paso {paso} de {PASOS_EMPLEADO.length}</span>}>
        {contenido}
      </FichaLateral>
    )
  }

  return (
    <ResponsiveShell open={open} onClose={onClose} size="md" title="Nuevo empleado">
      <ModalHeader title={titulo}
        subtitle={enPlantilla ? undefined : PASOS_EMPLEADO[paso - 1].label}
        step={enPlantilla ? undefined : { current: paso, total: PASOS_EMPLEADO.length }} onClose={onClose} />
      {contenido}
    </ResponsiveShell>
  )
}
