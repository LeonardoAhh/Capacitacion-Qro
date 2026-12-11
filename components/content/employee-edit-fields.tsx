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
import type { TransporteEmpleado } from "@/lib/hooks/useCapacitacion"
import { useReclutadores } from "@/lib/reclutamiento/reclutadores"
import { SIN_TRANSPORTE } from "@/lib/reclutamiento/rutas"
import { etiquetaClave, useCatalogoTransporte } from "@/lib/reclutamiento/transporte-catalogo"
import { SHOE_MAX, SHOE_MIN, validateShirtSize, validateShoeSize, type EmployeeGender } from "@/components/content/ehs-lockers/lockers-data"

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
  /** Quién lo reclutó; vacío = sin asignar. */
  reclutador_id: string
  /** Transporte (Reclutamiento › Rutas): vacío = sin asignar; "N/A" = no usa transporte. */
  ruta: string
  /** Parada del itinerario (referencia) y su colonia. */
  parada: string
  colonia: string
  /** Clave de horario de RH: de ella salen el turno del camión y los días que viaja. */
  clave_horario: string
  /** Tallas de uniforme (Lockers y Uniformes, employee_uniform_sizes): opcionales. */
  talla_playera: string
  talla_calzado: string
  /** Corte de la playera polo; vacío = sin capturar. */
  genero: "" | EmployeeGender
}

const SIN_RECLUTADOR = "ninguno"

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
    reclutador_id: employee.reclutador_id ?? "",
    ruta: employee.ruta ?? "",
    parada: employee.parada ?? "",
    colonia: employee.colonia ?? "",
    clave_horario: employee.clave_horario ?? "",
    // Las tallas viven en otra tabla: la ficha las carga aparte (employee-record-dialog).
    talla_playera: "",
    talla_calzado: "",
    genero: "",
  }
}

/** Ruta del formulario lista para guardar en Plantilla (vacío = null). */
export function transporteDe(form: EditEmployeeForm): Required<TransporteEmpleado> {
  return { ruta: form.ruta || null, parada: form.parada || null, colonia: form.colonia || null, clave_horario: form.clave_horario || null }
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
    reclutador_id: "",
    ruta: "",
    parada: "",
    colonia: "",
    clave_horario: "",
    talla_playera: "",
    talla_calzado: "",
    genero: "",
  }
}

export type PasoEmpleado = 1 | 2 | 3 | 4

/** Pasos del alta y de la ficha en edición, con los mismos campos en cada uno. */
export const PASOS_EMPLEADO: readonly { paso: PasoEmpleado; label: string }[] = [
  { paso: 1, label: "Datos personales" },
  { paso: 2, label: "Puesto" },
  { paso: 3, label: "Transporte" },
  { paso: 4, label: "Tallas" },
]

/** Primer faltante del paso en el alta, o null si está completo. */
export function faltaEnPaso(form: EditEmployeeForm, paso: PasoEmpleado): string | null {
  // Tallas: opcionales, pero lo que se escriba debe ser válido (mismas reglas que Lockers).
  if (paso === 4) return validateShirtSize(form.talla_playera).error ?? validateShoeSize(form.talla_calzado).error ?? null
  const faltan: [string, string][] = paso === 1
    ? [[form.nombre.trim(), "el nombre"], [form.fecha_ingreso.trim(), "la fecha de ingreso"],
      [form.fecha_nacimiento.trim(), "la fecha de nacimiento"], [form.email.trim(), "el correo"]]
    : paso === 2
      ? [[form.departamento, "el departamento"], [form.area, "el área"], [form.puesto, "el puesto"], [form.turno, "el turno"]]
      : [[form.ruta, "la ruta (o No usa transporte)"],
        ...(form.ruta && form.ruta !== SIN_TRANSPORTE ? [[form.clave_horario, "la clave de horario"], [form.parada, "la parada"]] as [string, string][] : [])]
  const falta = faltan.find(([valor]) => !valor)
  if (falta) return `Falta ${falta[1]}`
  if (paso === 1 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return "El correo no es válido"
  return null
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
 * Campos del empleado de un paso (datos personales, puesto o transporte), compartidos por la ficha y
 * el alta, en dos columnas. El jefe directo sale del departamento. En la ficha el número va en el
 * encabezado; el alta lo pasa en `numberField` junto a la fecha de ingreso. `required` marca todo lo
 * que el alta exige (en la ficha, solo el nombre). El alta no muestra el jefe directo
 * (`showJefe={false}`): se asigna igual, por el departamento.
 */
export function EmployeeEditFields({ form, onChange, paso, numberField, required = false, showJefe = true }: {
  form: EditEmployeeForm
  onChange: (form: EditEmployeeForm) => void
  paso: PasoEmpleado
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
  const nacimiento = (
    <div className="min-w-0 space-y-2">
      <FieldLabel htmlFor={`${fieldId}-nacimiento`} required={required}>Fecha de nacimiento</FieldLabel>
      <DateTextInput id={`${fieldId}-nacimiento`} required={required} value={form.fecha_nacimiento} onValueChange={fecha_nacimiento => set({ fecha_nacimiento })} className="min-w-0" />
    </div>
  )
  const correo = (
    <div className="min-w-0 space-y-2">
      <FieldLabel htmlFor={`${fieldId}-email`} required={required}>Correo</FieldLabel>
      <Input id={`${fieldId}-email`} type="email" required={required} maxLength={254} autoComplete="off" value={form.email} onChange={event => set({ email: event.target.value })} />
    </div>
  )

  if (paso === 4) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <FieldLabel htmlFor={`${fieldId}-playera`}>Talla de playera</FieldLabel>
          <Input id={`${fieldId}-playera`} autoComplete="off" placeholder="S, M, L, XL…" maxLength={4} value={form.talla_playera}
            onChange={event => set({ talla_playera: event.target.value.toUpperCase() })} className="uppercase" />
        </div>
        <div className="min-w-0 space-y-2">
          <FieldLabel htmlFor={`${fieldId}-calzado`}>Talla de calzado</FieldLabel>
          <Input id={`${fieldId}-calzado`} inputMode="numeric" autoComplete="off" placeholder={`${SHOE_MIN} a ${SHOE_MAX}`} maxLength={5} value={form.talla_calzado}
            onChange={event => set({ talla_calzado: event.target.value })} className="tabular-nums" />
        </div>
        <div className="min-w-0 space-y-2">
          <FieldLabel htmlFor={`${fieldId}-corte`}>Corte de playera</FieldLabel>
          <Select value={form.genero} onValueChange={genero => set({ genero: genero as EmployeeGender })}>
            <SelectTrigger id={`${fieldId}-corte`}><SelectValue placeholder="Selecciona" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="Hombre">Hombre</SelectItem>
              <SelectItem value="Mujer">Mujer</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <p className="self-end text-body-sm text-muted-foreground sm:pb-2">Opcional. Se usan en Lockers y Uniformes para entregas y requisiciones.</p>
        {/* En la ficha (autoguardado) se avisa aquí; el alta lo dice al pulsar Guardar. */}
        {!required && faltaEnPaso(form, 4) && <p role="alert" className="text-body-sm text-destructive sm:col-span-2">{faltaEnPaso(form, 4)}</p>}
      </div>
    )
  }

  if (paso === 3) {
    return <div className="grid grid-cols-1 gap-4 sm:grid-cols-2"><TransporteFields id={fieldId} form={form} set={set} required={required} /></div>
  }

  if (paso === 1) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Nombre y fecha de ingreso arriba; nacimiento y correo debajo. En el alta, el número va antes, a lo ancho. */}
        {numberField && <div className="min-w-0 sm:col-span-2 sm:max-w-[calc(50%-0.5rem)]">{numberField}</div>}
        <div className="min-w-0 space-y-2">
          <FieldLabel htmlFor={`${fieldId}-nombre`} required>Nombre completo</FieldLabel>
          <PersonNameInput id={`${fieldId}-nombre`} value={form.nombre} onValueChange={nombre => set({ nombre })} required />
        </div>
        {fecha}
        {nacimiento}
        {correo}
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
      <ReclutadorField id={`${fieldId}-reclutador`} value={form.reclutador_id} onChange={reclutador_id => set({ reclutador_id })} />
      {showJefe && (
        <div className="min-w-0 space-y-2">
          {/* Automático según el departamento: no se elige, así no hay errores de captura. */}
          <Label htmlFor={`${fieldId}-jefe`}>Jefe directo</Label>
          <Input id={`${fieldId}-jefe`} value={form.jefe_directo || "—"} readOnly tabIndex={-1} aria-describedby={`${fieldId}-jefe-ayuda`} />
          <p id={`${fieldId}-jefe-ayuda`} className="sr-only">Se asigna según el departamento.</p>
        </div>
      )}
    </div>
  )
}

/** Reclutador que lo contrató (indicadores de Reclutamiento). Solo activos, más el que ya tenga. */
function ReclutadorField({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  const reclutadores = useReclutadores()
  const opciones = (reclutadores ?? []).filter(r => r.activo || r.id === value)
  return (
    <div className="min-w-0 space-y-2">
      <Label htmlFor={id}>Reclutador</Label>
      <Select value={value || SIN_RECLUTADOR} onValueChange={elegido => onChange(elegido === SIN_RECLUTADOR ? "" : elegido)}>
        <SelectTrigger id={id} loading={!reclutadores}><SelectValue placeholder="Selecciona" /></SelectTrigger>
        <SelectContent className="max-h-60">
          <SelectItem value={SIN_RECLUTADOR}>Sin asignar</SelectItem>
          {opciones.map(r => <SelectItem key={r.id} value={r.id}>{nombrePropio(r.nombre)}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
}

const SIN_ASIGNAR = "sin-asignar"

/**
 * Transporte (Reclutamiento › Rutas): ruta, parada del itinerario de esa ruta y clave de horario.
 * Lo que ya tenía el empleado se muestra aunque no esté en el catálogo, para no dejarlo en blanco.
 */
function TransporteFields({ id, form, set, required }: { id: string; form: EditEmployeeForm; set: (patch: Partial<EditEmployeeForm>) => void; required: boolean }) {
  const catalogo = useCatalogoTransporte()
  const usaTransporte = Boolean(form.ruta) && form.ruta !== SIN_TRANSPORTE
  const ruta = catalogo?.rutas.find(r => r.nombre === form.ruta)
  const clave = (p: { colonia: string; referencia: string }) => `${p.colonia}|${p.referencia}`
  const actual = form.parada ? clave({ colonia: form.colonia, referencia: form.parada }) : SIN_ASIGNAR
  // Paradas de la ruta (sin repetir) y, si no está entre ellas, la que ya tenía.
  const paradas = [...new Map([
    ...(form.parada ? [[actual, { colonia: form.colonia, referencia: form.parada }] as const] : []),
    ...(ruta?.paradas ?? []).map(p => [clave(p), p] as const),
  ]).entries()]
  const rutas = catalogo?.rutas.map(r => r.nombre) ?? []
  const claves = catalogo?.claves ?? []

  return (
    <>
      <div className="min-w-0 space-y-2">
        <FieldLabel htmlFor={`${id}-ruta`} required={required}>Ruta</FieldLabel>
        <Select value={form.ruta || SIN_ASIGNAR}
          onValueChange={elegida => set({ ruta: elegida === SIN_ASIGNAR ? "" : elegida, parada: "", colonia: "" })}>
          <SelectTrigger id={`${id}-ruta`} loading={!catalogo}><SelectValue placeholder="Selecciona" /></SelectTrigger>
          <SelectContent className="max-h-60">
            <SelectItem value={SIN_ASIGNAR}>Sin asignar</SelectItem>
            <SelectItem value={SIN_TRANSPORTE}>No usa transporte</SelectItem>
            {(form.ruta && form.ruta !== SIN_TRANSPORTE && !rutas.includes(form.ruta) ? [form.ruta, ...rutas] : rutas)
              .map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="min-w-0 space-y-2">
        <FieldLabel htmlFor={`${id}-clave`} required={required && usaTransporte}>Clave de horario</FieldLabel>
        <Select value={form.clave_horario || SIN_ASIGNAR} onValueChange={clave => set({ clave_horario: clave === SIN_ASIGNAR ? "" : clave })}>
          <SelectTrigger id={`${id}-clave`} loading={!catalogo}><SelectValue placeholder="Selecciona" /></SelectTrigger>
          <SelectContent className="max-h-60">
            <SelectItem value={SIN_ASIGNAR}>Sin asignar</SelectItem>
            {form.clave_horario && !claves.some(c => c.clave === form.clave_horario) && (
              <SelectItem value={form.clave_horario}>{form.clave_horario}</SelectItem>
            )}
            {claves.map(c => <SelectItem key={c.clave} value={c.clave}>{etiquetaClave(c)}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="min-w-0 space-y-2 sm:col-span-2">
        <FieldLabel htmlFor={`${id}-parada`} required={required && usaTransporte}>Parada</FieldLabel>
        <Select value={actual} disabled={!usaTransporte}
          onValueChange={elegida => {
            const parada = paradas.find(([valor]) => valor === elegida)?.[1]
            set({ parada: parada?.referencia ?? "", colonia: parada?.colonia ?? "" })
          }}>
          <SelectTrigger id={`${id}-parada`} loading={!catalogo}><SelectValue placeholder={usaTransporte ? "Selecciona" : "Elige primero la ruta"} /></SelectTrigger>
          <SelectContent className="max-h-60">
            <SelectItem value={SIN_ASIGNAR}>Sin asignar</SelectItem>
            {paradas.map(([valor, p]) => (
              <SelectItem key={valor} value={valor}>
                {[p.colonia && nombrePropio(p.colonia), p.referencia].filter(Boolean).join(" · ")}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </>
  )
}
