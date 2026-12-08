"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useId, type ReactNode } from "react"
import { DateTextInput } from "@/components/ui/date-text-input"
import { PersonNameInput } from "@/components/ui/employee-inputs"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { departamentoEn, TURNOS } from "@/lib/catalogo"
import type { CatalogoOrganizacional } from "@/lib/catalogos/organizacion-base"
import { useCatalogoOrganizacional } from "@/lib/hooks/useCatalogoOrganizacional"
import type { Employee } from "@/lib/hooks"

/** Jefe de área del departamento según el catálogo (el primero); vacío si no tiene. */
function jefeDeDepartamento(catalogo: CatalogoOrganizacional, departamento: string): string {
  const llave = departamentoEn(catalogo.jefesPorDepartamento, departamento)
  return llave ? catalogo.jefesPorDepartamento[llave]?.[0] ?? "" : ""
}

export interface EditEmployeeForm {
  nombre: string
  departamento: string
  area: string
  puesto: string
  turno: string
  fecha_ingreso: string
  jefe_directo: string
  fecha_nacimiento: string
  email: string
}

/**
 * El jefe directo no se captura: sale del departamento. Si el departamento no tiene jefe en el
 * catálogo, se conserva el que ya traía el empleado.
 */
export function employeeToForm(employee: Employee, catalogo: CatalogoOrganizacional): EditEmployeeForm {
  const departamento = employee.departamento ?? ""
  return {
    nombre: employee.nombre,
    departamento,
    area: employee.area ?? "",
    puesto: employee.puesto ?? "",
    turno: employee.turno ?? "",
    fecha_ingreso: employee.fecha_ingreso ?? "",
    jefe_directo: jefeDeDepartamento(catalogo, departamento) || (employee.jefe_directo ?? ""),
    fecha_nacimiento: employee.fecha_nacimiento ?? "",
    email: employee.email ?? "",
  }
}

/** Formulario vacío para el alta: ingreso hoy, el resto por elegir. */
export function emptyEmployeeForm(fechaIngreso: string): EditEmployeeForm {
  return {
    nombre: "",
    departamento: "",
    area: "",
    puesto: "",
    turno: "",
    fecha_ingreso: fechaIngreso,
    jefe_directo: "",
    fecha_nacimiento: "",
    email: "",
  }
}

/** Faltantes del alta, en el orden del formulario; vacío si está completo. */
export function missingEmployeeFields(form: EditEmployeeForm): string[] {
  const faltan: [string, string][] = [
    [form.nombre.trim(), "el nombre"], [form.departamento, "el departamento"], [form.area, "el área"],
    [form.puesto, "el puesto"], [form.turno, "el turno"], [form.fecha_ingreso.trim(), "la fecha de ingreso"],
    [form.fecha_nacimiento.trim(), "la fecha de nacimiento"], [form.email.trim(), "el correo"],
  ]
  return faltan.filter(([valor]) => !valor).map(([, nombre]) => nombre)
}

function FieldLabel({ htmlFor, required, children }: { htmlFor: string; required?: boolean; children: ReactNode }) {
  return (
    <Label htmlFor={htmlFor}>
      {children}
      {required && <><span aria-hidden="true" className="text-destructive"> *</span><span className="sr-only"> (obligatorio)</span></>}
    </Label>
  )
}

/**
 * Campos del empleado, compartidos por la ficha y el alta. El jefe directo sale del departamento.
 * En la ficha el número va en el encabezado; el alta lo pasa en `numberField` y entonces la fecha de
 * ingreso sube junto a él. `required` marca todo lo que el alta exige (en la ficha, solo el nombre).
 * El alta no muestra el jefe directo (`showJefe={false}`): se asigna igual, por el departamento.
 */
export function EmployeeEditFields({ form, onChange, numberField, required = false, showJefe = true }: {
  form: EditEmployeeForm
  onChange: (form: EditEmployeeForm) => void
  numberField?: ReactNode
  required?: boolean
  showJefe?: boolean
}) {
  const fieldId = useId()
  const set = (patch: Partial<EditEmployeeForm>) => onChange({ ...form, ...patch })
  const { catalogo, loading } = useCatalogoOrganizacional()
  const departamentos = Object.keys(catalogo.jerarquia)
  // El empleado puede traer el departamento con otra acentuación que la base.
  const llave = departamentoEn(catalogo.jerarquia, form.departamento)
  const areas = llave ? catalogo.jerarquia[llave].areas : []
  const puestos = llave ? catalogo.jerarquia[llave].puestos : []
  // Lo guardado se muestra aunque ya no esté en el catálogo, para no dejar el campo en blanco.
  const conActual = (opciones: string[], actual: string) => actual && !opciones.includes(actual) ? [actual, ...opciones] : opciones
  const fecha = (
    <div className="min-w-0 space-y-2">
      <FieldLabel htmlFor={`${fieldId}-fecha`} required={required}>Fecha de ingreso</FieldLabel>
      <DateTextInput id={`${fieldId}-fecha`} value={form.fecha_ingreso} onValueChange={fecha_ingreso => set({ fecha_ingreso })} className="min-w-0" />
    </div>
  )

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {numberField && <>{numberField}{fecha}</>}

      <div className="min-w-0 space-y-2 sm:col-span-2">
        <FieldLabel htmlFor={`${fieldId}-nombre`} required>Nombre completo</FieldLabel>
        <PersonNameInput id={`${fieldId}-nombre`} value={form.nombre} onValueChange={nombre => set({ nombre })} required />
      </div>

      <div className="min-w-0 space-y-2">
        <FieldLabel htmlFor={`${fieldId}-departamento`} required={required}>Departamento</FieldLabel>
        <Select value={form.departamento} onValueChange={departamento => set({ departamento, area: "", puesto: "", jefe_directo: jefeDeDepartamento(catalogo, departamento) })}>
          <SelectTrigger id={`${fieldId}-departamento`} loading={loading}><SelectValue placeholder="Selecciona" /></SelectTrigger>
          <SelectContent className="max-h-60">
            {conActual(departamentos, form.departamento).map(d => <SelectItem key={d} value={d}>{nombrePropio(d)}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="min-w-0 space-y-2">
        <FieldLabel htmlFor={`${fieldId}-area`} required={required}>Área</FieldLabel>
        <Select value={form.area} onValueChange={area => set({ area })} disabled={!loading && areas.length === 0}>
          <SelectTrigger id={`${fieldId}-area`} loading={loading}><SelectValue placeholder="Selecciona" /></SelectTrigger>
          <SelectContent className="max-h-60">
            {conActual(areas, form.area).map(a => <SelectItem key={a} value={a}>{nombrePropio(a)}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="min-w-0 space-y-2">
        <FieldLabel htmlFor={`${fieldId}-puesto`} required={required}>Puesto</FieldLabel>
        <Select value={form.puesto} onValueChange={puesto => set({ puesto })} disabled={!loading && puestos.length === 0}>
          <SelectTrigger id={`${fieldId}-puesto`} loading={loading}><SelectValue placeholder="Selecciona" /></SelectTrigger>
          <SelectContent className="max-h-60">
            {conActual(puestos, form.puesto).map(p => <SelectItem key={p} value={p}>{nombrePropio(p)}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="min-w-0 space-y-2">
        <FieldLabel htmlFor={`${fieldId}-turno`} required={required}>Turno</FieldLabel>
        <Select value={form.turno} onValueChange={turno => set({ turno })}>
          <SelectTrigger id={`${fieldId}-turno`}><SelectValue placeholder="Selecciona" /></SelectTrigger>
          <SelectContent>
            {TURNOS.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {showJefe && (
        <div className="min-w-0 space-y-2">
          {/* Automático según el departamento: no se elige, así no hay errores de captura. */}
          <Label htmlFor={`${fieldId}-jefe`}>Jefe directo</Label>
          <Input id={`${fieldId}-jefe`} value={form.jefe_directo || "—"} readOnly tabIndex={-1} aria-describedby={`${fieldId}-jefe-ayuda`} />
          <p id={`${fieldId}-jefe-ayuda`} className="sr-only">Se asigna según el departamento.</p>
        </div>
      )}
      {!numberField && fecha}

      <div className="min-w-0 space-y-2">
        <FieldLabel htmlFor={`${fieldId}-nacimiento`} required={required}>Fecha de nacimiento</FieldLabel>
        <DateTextInput id={`${fieldId}-nacimiento`} required={required} value={form.fecha_nacimiento} onValueChange={fecha_nacimiento => set({ fecha_nacimiento })} className="min-w-0" />
      </div>
      <div className="min-w-0 space-y-2">
        <FieldLabel htmlFor={`${fieldId}-email`} required={required}>Correo</FieldLabel>
        <Input id={`${fieldId}-email`} type="email" required={required} maxLength={254} autoComplete="off" value={form.email} onChange={event => set({ email: event.target.value })} />
      </div>
    </div>
  )
}
