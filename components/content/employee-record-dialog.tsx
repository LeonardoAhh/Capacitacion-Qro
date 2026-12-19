"use client"

import { Cajetin } from "@/components/ui/cajetin"
import { RECORD_FIELDS_INLINE, RecordField } from "@/components/ui/record-field"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { CalendarCheck, Printer, UserMinus } from "lucide-react"
import { Checkbox } from "@/components/ui/checkbox"
import { DateTextInput } from "@/components/ui/date-text-input"
import { Input } from "@/components/ui/input"
import { Field } from "@/components/ui/field"
import { hoyISO } from "@/lib/fechas"
import { ChoiceToggle } from "@/components/ui/choice-toggle"
import { RecordDialog, type RecordDialogNavigation, type RecordDialogSection } from "@/components/ui/record-dialog"
import { SaveStatus } from "@/components/ui/save-status"
import { formatDate, type Employee, type NuevoIngreso } from "@/lib/hooks"
import { combineAutosaveStatus, useAutosave } from "@/lib/hooks/useAutosave"
import { buildRecontratacionData } from "@/lib/hooks/useRecontratacion"
import { notify, notifyError } from "@/lib/notify"
import { imagenesListas } from "@/lib/imagenes-listas"
import { OPCIONES_IMPRESION_INICIALES, RESPUESTAS_FORMATO, textoFormato, type OpcionesImpresion } from "@/lib/recontratacion-impresion"
import { EmployeeEditFields, employeeToForm, faltaEnPaso, PASOS_EMPLEADO, type EditEmployeeForm, type PasoEmpleado } from "./employee-edit-fields"
import { asignarLocker, saveEmployeeUniformSizes } from "./ehs-lockers/lockers-data"
import { LockerCombobox, useLockersDisponibles } from "./ehs-lockers/locker-combobox"
import { usaLocker, zonaLocker, type ZonaLocker } from "@/lib/lockers-zonas"
import { supabase } from "@/lib/supabase/client"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import type { BajaEmpleado } from "@/lib/hooks/useCapacitacion"
import { porTipo, useMotivosBaja } from "@/lib/reclutamiento/motivos-baja"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SIN_TRANSPORTE } from "@/lib/reclutamiento/rutas"
import { useCatalogoOrganizacional } from "@/lib/hooks/useCatalogoOrganizacional"
import { useContextoAsistente } from "@/lib/asistente/contexto-pantalla"
import { SeguimientoIngresoFields, type SeguimientoValue } from "./plantilla/seguimiento-ingreso-fields"
import RecontratacionPrint, { type RecontratacionPrintData } from "./recontratacion-print"

const seguimientoDe = (ingreso: NuevoIngreso | null | undefined): SeguimientoValue | null =>
  ingreso ? { tipo_contrato: ingreso.tipo_contrato, rg_rec_048: ingreso.rg_rec_048 } : null

/**
 * Ficha del empleado (RecordDialog en FichaLateral): ver, editar, seguimiento, imprimir formato y
 * dar de baja en una sola ficha junto a la tabla. Quien edita cambia los campos directamente y se guardan solos tras una pausa; quien
 * solo consulta ve los datos. Si es nuevo ingreso, el pie abre Seguimiento e Imprimir
 * dentro del mismo modal. Dar de baja pide la fecha de baja (se guarda para los indicadores de
 * Reclutamiento) y confirma tras escribir BAJA.
 */
export function EmployeeRecordDialog({ employee, ingreso, open, canEdit, navigation, onClose, onSave, onSaveSeguimiento, onDelete }: {
  employee: Employee | null
  /** Registro de seguimiento si el empleado es nuevo ingreso. */
  ingreso?: NuevoIngreso | null
  open: boolean
  canEdit: boolean
  /** Navegación ‹ › entre empleados visibles en Plantilla sin cerrar el modal. */
  navigation?: RecordDialogNavigation
  onClose: () => void
  /** Guardan sin notificación de éxito; el estado se ve en el encabezado. */
  onSave: (employee: Employee, form: EditEmployeeForm) => Promise<boolean>
  onSaveSeguimiento: (ingreso: NuevoIngreso, value: SeguimientoValue) => Promise<boolean>
  /** Da de baja y elimina al empleado; devuelve false si falló (y ya avisó el error). */
  onDelete: (employee: Employee, baja: BajaEmpleado) => Promise<boolean>
}) {
  const { catalogo } = useCatalogoOrganizacional()
  const [form, setForm] = useState<EditEmployeeForm | null>(() => employee && employeeToForm(employee, catalogo))
  const [seguimiento, setSeguimiento] = useState<SeguimientoValue | null>(() => seguimientoDe(ingreso))
  const [missingName, setMissingName] = useState(false)
  const [printOptions, setPrintOptions] = useState<OpcionesImpresion>(OPCIONES_IMPRESION_INICIALES)
  const [documento, setDocumento] = useState<RecontratacionPrintData | null>(null)
  const [preparandoImpresion, setPreparandoImpresion] = useState(false)
  const [baja, setBaja] = useState<BajaEmpleado>({ fecha: hoyISO(), motivo: "", motivoId: "" })
  const motivosBaja = useMotivosBaja()
  // Paso que se edita; se conserva al pasar con ‹ › a otro empleado (p. ej. asignar rutas en fila).
  const [paso, setPaso] = useState<PasoEmpleado>(1)
  useAlCambiar(open, abierto => { if (abierto) setPaso(1) })
  useContextoAsistente("ficha-empleado", {
    "Empleado abierto": open && employee ? `${employee.numero ? `#${employee.numero} ` : ""}${employee.nombre}` : null,
    "Departamento del empleado": open && employee ? employee.departamento : null,
    "Puesto del empleado": open && employee ? employee.puesto : null,
  })
  const hojaRef = useRef<HTMLDivElement>(null)

  const autosave = useAutosave<{ employee: Employee; form: EditEmployeeForm }>(
    ({ employee: target, form: value }) => onSave(target, value),
  )
  // Las tallas viven en employee_uniform_sizes (Lockers): se guardan aparte del empleado.
  const autosaveTallas = useAutosave<{ employeeId: string; form: EditEmployeeForm }>(({ employeeId, form: value }) =>
    saveEmployeeUniformSizes(employeeId, value.talla_playera || null, value.talla_calzado || null, value.corte || null)
      .then(() => true)
      .catch(err => { notifyError("No se pudieron guardar las tallas", err); return false }))
  // Locker: se asigna al elegirlo (suelta el que tenía); si falla, vuelve al anterior. Solo los de su
  // zona (departamento y género); los departamentos sin lockers no ven el campo.
  const [locker, setLocker] = useState<string | null>(null)
  const zona = zonaLocker(form?.departamento, form?.genero)
  const lockers = useLockersDisponibles(open && canEdit, zona)
  const autosaveLocker = useAutosave<{ employeeId: string; numero: string; zona: ZonaLocker; anterior: string | null }>(({ employeeId, numero, zona: destino, anterior }) =>
    asignarLocker(employeeId, numero, destino)
      .then(() => { lockers.actualizar(numero, anterior); return true })
      .catch(err => { setLocker(anterior); notifyError("No se pudo asignar el locker", err); return false }))
  const autosaveSeguimiento = useAutosave<{ ingreso: NuevoIngreso; value: SeguimientoValue }>(
    ({ ingreso: target, value }) => onSaveSeguimiento(target, value),
  )

  // Cada apertura parte de los datos actuales del empleado y de su seguimiento.
  const [openedFor, setOpenedFor] = useState<string | null>(open ? employee?.id ?? null : null)
  const currentKey = open ? employee?.id ?? null : null
  if (currentKey !== openedFor) {
    setOpenedFor(currentKey)
    if (open && employee) {
      setForm(employeeToForm(employee, catalogo))
      setLocker(null)
      setSeguimiento(seguimientoDe(ingreso))
      setMissingName(false)
      setPrintOptions(OPCIONES_IMPRESION_INICIALES)
      setBaja({ fecha: hoyISO(), motivo: "", motivoId: "" })
      setDocumento(null)
      setPreparandoImpresion(false)
      // Otra fila cambia la ficha sin cerrarla: lo pendiente del empleado anterior se guarda ya.
      void autosave.flush()
      void autosaveSeguimiento.flush()
      void autosaveTallas.flush()
      void autosaveLocker.flush()
    }
  }

  // Al abrir la ficha se leen sus tallas y su locker (sin disparar guardado).
  useEffect(() => {
    if (!openedFor) return
    let vigente = true
    void Promise.resolve(supabase.from("employee_uniform_sizes").select("talla_playera, talla_calzado, genero").eq("employee_id", openedFor).maybeSingle())
      .then(({ data }) => {
        if (!vigente || !data) return
        setForm(actual => actual && { ...actual, talla_playera: data.talla_playera ?? "", talla_calzado: data.talla_calzado ?? "", corte: data.genero ?? "" })
      })
    void Promise.resolve(supabase.from("lockers").select("numero").eq("employee_id", openedFor).maybeSingle())
      .then(({ data }) => { if (vigente) setLocker(data?.numero ?? null) })
    return () => { vigente = false }
  }, [openedFor])

  // Al montar el formato imprimible, dispara la impresión del navegador y limpia al terminar.
  useEffect(() => {
    if (!documento || !hojaRef.current) return
    let activo = true
    const terminar = () => {
      if (!activo) return
      setDocumento(null)
      setPreparandoImpresion(false)
    }
    void imagenesListas(hojaRef.current).then(() => {
      if (!activo) return
      window.addEventListener("afterprint", terminar, { once: true })
      window.print()
    })
    return () => {
      activo = false
      window.removeEventListener("afterprint", terminar)
    }
  }, [documento])

  if (!employee) return null

  const change = (next: EditEmployeeForm) => {
    const tallasCambiaron = !form || next.talla_playera !== form.talla_playera || next.talla_calzado !== form.talla_calzado || next.corte !== form.corte
    setForm(next)
    if (tallasCambiaron && employee) {
      // Solo se guardan tallas válidas; el aviso del paso dice qué corregir.
      if (faltaEnPaso(next, 4)) autosaveTallas.reset()
      else autosaveTallas.schedule({ employeeId: employee.id, form: next })
      return
    }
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

  const updatePrintOptions = (cambios: Partial<OpcionesImpresion>) =>
    setPrintOptions(current => ({ ...current, ...cambios }))

  const imprimirFormato = async () => {
    if (!ingreso || preparandoImpresion) return
    setPreparandoImpresion(true)
    try {
      const registroActual: NuevoIngreso = {
        ...ingreso,
        nombre: form?.nombre.trim() ? form.nombre.trim().toLocaleUpperCase("es-MX") : ingreso.nombre,
        puesto: form ? (form.puesto || null) : ingreso.puesto,
        departamento: form ? (form.departamento || null) : ingreso.departamento,
        turno: form ? (form.turno || null) : ingreso.turno,
        jefe_area: form ? (form.jefe_directo || null) : ingreso.jefe_area,
        tipo_contrato: seguimiento?.tipo_contrato ?? ingreso.tipo_contrato,
        rg_rec_048: seguimiento?.rg_rec_048 ?? ingreso.rg_rec_048,
      }
      const cargado = await buildRecontratacionData(registroActual)
      setDocumento(cargado)
    } catch {
      notify.error("No se pudo cargar el formato")
      setPreparandoImpresion(false)
    }
  }

  const close = () => {
    // Lo pendiente se guarda al cerrar, sin esperar la pausa.
    void autosave.flush()
    void autosaveSeguimiento.flush()
    void autosaveTallas.flush()
    void autosaveLocker.flush()
    setDocumento(null)
    setPreparandoImpresion(false)
    onClose()
  }

  const navigate = (go: () => void) => {
    // Guarda cambios pendientes antes de saltar al empleado anterior o siguiente.
    void autosave.flush()
    void autosaveSeguimiento.flush()
    void autosaveTallas.flush()
    void autosaveLocker.flush()
    go()
  }

  const resolvedNavigation: RecordDialogNavigation | undefined = navigation
    ? {
        ...navigation,
        onPrevious: () => navigate(navigation.onPrevious),
        onNext: () => navigate(navigation.onNext),
      }
    : undefined

  const status = missingName ? "error" : combineAutosaveStatus(autosave.status, autosaveSeguimiento.status, autosaveTallas.status, autosaveLocker.status)

  // El seguimiento se edita solo en modo edición; en la vista previa se ve de solo lectura.
  const seguimientoSection = (readOnly: boolean): RecordDialogSection | null => ingreso && seguimiento ? {
    id: "seguimiento",
    title: "Seguimiento de ingreso",
    label: "Seguimiento",
    icon: <CalendarCheck aria-hidden="true" />,
    content: <SeguimientoIngresoFields record={ingreso} value={seguimiento} readOnly={readOnly} onChange={changeSeguimiento} />,
  } : null
  const imprimirSection: RecordDialogSection | null = ingreso && seguimiento
    ? {
        id: "imprimir-formato",
        title: "Imprimir formato",
        label: "Imprimir",
        icon: <Printer aria-hidden="true" />,
        hideStatus: true,
        content: (
          <div className="grid gap-6 dense:gap-4">
            <ChoiceToggle
              id="reco-rg"
              label="RG-REC-048 requisitado y entregado"
              value={printOptions.rg}
              options={RESPUESTAS_FORMATO}
              onChange={rg => updatePrintOptions({ rg })}
            />
            <ChoiceToggle
              id="reco-autoriza"
              label="¿Autoriza contrato indeterminado?"
              value={printOptions.autoriza}
              options={RESPUESTAS_FORMATO}
              onChange={autoriza => updatePrintOptions({ autoriza })}
            />
            <label className="flex min-h-(--control-height) cursor-pointer items-center gap-3 text-body-md text-foreground">
              <Checkbox
                checked={printOptions.observacion}
                onCheckedChange={checked => updatePrintOptions({ observacion: checked === true })}
              />
              Mostrar «El área no entregó» en evaluaciones sin calificación
            </label>
          </div>
        ),
        action: {
          label: "Imprimir",
          onClick: () => void imprimirFormato(),
          loading: preparandoImpresion,
        },
      }
    : null
  const sections = [seguimientoSection(!canEdit), imprimirSection].filter((item): item is RecordDialogSection => item !== null)
  const previewSections = [seguimientoSection(true), imprimirSection].filter((item): item is RecordDialogSection => item !== null)

  return (
    <>
      <RecordDialog
        enFicha
        open={open}
        onClose={close}
        title={employee.numero ? `Empleado ${employee.numero}` : "Empleado"}
        status={canEdit ? <SaveStatus status={status} error={missingName ? "Falta el nombre" : undefined} /> : undefined}
        navigation={resolvedNavigation}
        preview={(
          <div className="space-y-4">
            <Cajetin>
              <RecordField label="Puesto">{employee.puesto}</RecordField>
              <RecordField label="Área">{employee.area}</RecordField>
              <RecordField label="Turno">{employee.turno}</RecordField>
              <RecordField label="Ingreso">{employee.fecha_ingreso ? formatDate(employee.fecha_ingreso) : null}</RecordField>
            </Cajetin>
            <dl className={RECORD_FIELDS_INLINE}>
              <RecordField inline label="Nombre">{employee.nombre}</RecordField>
              <RecordField inline label="Departamento">{employee.departamento}</RecordField>
              <RecordField inline label="Ruta">{employee.ruta === SIN_TRANSPORTE ? "No usa transporte" : employee.ruta}</RecordField>
              {employee.ruta !== SIN_TRANSPORTE && (
                <RecordField inline label="Parada">{[employee.colonia && nombrePropio(employee.colonia), employee.parada].filter(Boolean).join(" · ") || null}</RecordField>
              )}
              <RecordField inline label="Jefe directo">{employee.jefe_directo}</RecordField>
            </dl>
          </div>
        )}
        detail={canEdit && form ? (
          <Tabs value={String(paso)} onValueChange={valor => setPaso(Number(valor) as PasoEmpleado)} className="grid gap-4">
            <TabsList aria-label="Pasos de la ficha">
              {PASOS_EMPLEADO.map(p => <TabsTrigger key={p.paso} value={String(p.paso)}>{p.paso}. {p.label}</TabsTrigger>)}
            </TabsList>
            {PASOS_EMPLEADO.map(p => (
              <TabsContent key={p.paso} value={String(p.paso)} className="mt-0">
                <EmployeeEditFields form={form} onChange={change} paso={p.paso}
                  lockerField={usaLocker(form.departamento) && (
                    <Field label="Locker" id="ficha-empleado-locker" hint={zona ? `Zona ${zona}` : "Elige su género en Datos personales para ver los lockers de su zona."}>
                      <LockerCombobox id="ficha-empleado-locker" value={locker} disabled={!zona} disponibles={lockers.disponibles} error={lockers.error}
                        onSelect={numero => {
                          if (numero === locker || !zona) return
                          autosaveLocker.schedule({ employeeId: employee.id, numero, zona, anterior: locker })
                          setLocker(numero)
                          void autosaveLocker.flush()
                        }} />
                    </Field>
                  )} />
              </TabsContent>
            ))}
          </Tabs>
        ) : undefined}
        sections={sections}
        previewSections={previewSections}
        remove={canEdit ? {
          label: "Baja",
          icon: <UserMinus aria-hidden="true" />,
          title: "¿Dar de baja al empleado?",
          confirmLabel: "Dar de baja",
          // El número es lo que identifica al empleado en la ficha (y es corto); el nombre solo si no tiene número.
          description: (
            <div className="space-y-4">
              <p>Se dará de baja {employee.numero ? `al empleado ${employee.numero}` : `a ${nombrePropio(employee.nombre)}`}. No se puede deshacer.</p>
              {/* Refleja dar_de_baja_empleado y las llaves de employees: si cambian, cambia esta lista. */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <h3 className="text-label-sm text-foreground">Se borra</h3>
                  <ul className="list-disc space-y-1 pl-4 text-body-sm text-muted-foreground">
                    <li>Su ficha y sus tallas de uniforme</li>
                    {ingreso && <li>Su seguimiento de ingreso</li>}
                    <li>Sus datos de promoción</li>
                    <li>Su locker, que queda libre</li>
                  </ul>
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-label-sm text-foreground">Se conserva</h3>
                  <ul className="list-disc space-y-1 pl-4 text-body-sm text-muted-foreground">
                    <li>La baja con su fecha y motivo</li>
                    <li>Sus cursos tomados</li>
                    <li>Sus evaluaciones de desempeño</li>
                    <li>Incidencias, retardos y actas</li>
                    <li>Vacaciones, accidentes y entregas de uniforme</li>
                  </ul>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
                <Field label="Fecha de baja">
                  <DateTextInput id="baja-fecha" value={baja.fecha} onValueChange={fecha => setBaja(actual => ({ ...actual, fecha }))} />
                </Field>
                <Field label="Motivo de baja" id="baja-tipo-motivo">
                  <Select value={baja.motivoId} onValueChange={motivoId => setBaja(actual => ({ ...actual, motivoId }))}>
                    <SelectTrigger id="baja-tipo-motivo" loading={!motivosBaja}><SelectValue placeholder="Selecciona" /></SelectTrigger>
                    <SelectContent className="max-h-72">
                      {porTipo((motivosBaja ?? []).filter(m => m.activo)).map(([tipo, motivos]) => (
                        <SelectGroup key={tipo}>
                          <SelectLabel>{tipo}</SelectLabel>
                          {motivos.map(m => <SelectItem key={m.id} value={m.id}>{m.motivo}</SelectItem>)}
                        </SelectGroup>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              <Field label="Detalle (opcional)">
                <Input id="baja-motivo" value={baja.motivo} maxLength={200} onChange={event => setBaja(actual => ({ ...actual, motivo: event.target.value }))} />
              </Field>
            </div>
          ),
          confirmText: "BAJA",
          onConfirm: () => {
            if (!baja.fecha) {
              notify.error("Escribe la fecha de baja")
              return Promise.resolve(false)
            }
            if (!baja.motivoId) {
              notify.error("Elige el motivo de la baja")
              return Promise.resolve(false)
            }
            // Lo que faltaba guardar ya no aplica: el empleado se va.
            autosave.reset()
            autosaveSeguimiento.reset()
            return onDelete(employee, baja)
          },
        } : undefined}
      />

      {/* En <body> y oculto en pantalla: solo lo ve la impresión (reglas de .print-area en globals.css). */}
      {documento && createPortal(
        <div ref={hojaRef} className="hidden print:block">
          <RecontratacionPrint
            data={documento}
            mostrarObservacionAreaNoEntrego={printOptions.observacion}
            rgEstado={textoFormato(printOptions.rg)}
            autorizacionContrato={textoFormato(printOptions.autoriza)}
          />
        </div>,
        document.body,
      )}
    </>
  )
}
