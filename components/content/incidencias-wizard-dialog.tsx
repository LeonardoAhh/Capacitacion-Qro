"use client"

import { Spinner } from "@/components/ui/spinner"
import { useEffect, useId, useState, type ComponentProps } from "react"
import { createPortal } from "react-dom"
import { ChoiceToggle, type ChoiceOption } from "@/components/ui/choice-toggle"
import { EmployeeNumberInput } from "@/components/ui/employee-inputs"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ModalViews } from "@/components/ui/modal-views"
import { ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { ActaForm, blankActaForm, guardarActa } from "@/components/content/acta-form"
import { useCapturaPorDia } from "@/components/content/registro-por-dia-captura"
import { RegistroPorDiaFields } from "@/components/content/registro-por-dia-fields"
import { useActasSeguimiento } from "@/lib/hooks/useActasSeguimiento"
import { useRegistrosPorDia } from "@/lib/hooks/useRegistrosPorDia"
import {
  INCUMPLIMIENTOS_CONFIG, OMISIONES_MARCAJE_CONFIG, RETARDOS_CONFIG,
  type RegistroPorDia, type RegistroPorDiaConfig,
} from "@/lib/plantilla/registros-por-dia"
import { numeroEmpleadoEnUso } from "@/lib/validations/numero-empleado-en-uso"

/** Espera tras la última tecla antes de buscar el número. */
const ESPERA_MS = 300

type Paso = "empleado" | "tipo" | "captura"
const ORDEN: readonly Paso[] = ["empleado", "tipo", "captura"]

type TipoRegistro = "acta" | "incumplimiento" | "retardo" | "omision"

/**
 * Nombres cortos: caben en una línea en dos columnas. Las incidencias se cargan de forma masiva y
 * Accidentes solo se consulta, así que ninguno se captura aquí.
 */
const TIPOS: readonly ChoiceOption<TipoRegistro>[] = [
  { value: "acta", label: "Acta" },
  { value: "incumplimiento", label: "Incumplimiento" },
  { value: "retardo", label: "Retardo" },
  { value: "omision", label: "Omisión", ariaLabel: "Omisión de marcaje" },
]

const POR_DIA: Partial<Record<TipoRegistro, RegistroPorDiaConfig>> = {
  incumplimiento: INCUMPLIMIENTOS_CONFIG,
  retardo: RETARDOS_CONFIG,
  omision: OMISIONES_MARCAJE_CONFIG,
}

/** Resultado de buscar un número: el nombre, `null` si no está en Plantilla, o error de consulta. */
type Busqueda = { numero: string; nombre: string | null; error?: boolean }

interface CapturaProps {
  numeroEmpleado: string
  /** Lugar del pie del modal: cada captura pone ahí su Atrás y Guardar. */
  pie: HTMLElement | null
  onBack: () => void
  onSaved: () => void
}

/** Pie de la captura, en su lugar fijo bajo las vistas que se deslizan. */
function Pie({ pie, ...props }: { pie: HTMLElement | null } & ComponentProps<typeof ModalFooter>) {
  return pie ? createPortal(<ModalFooter cancelLabel="Atrás" {...props} />, pie) : null
}

function CapturaActa({ numeroEmpleado, pie, onBack, onSaved }: CapturaProps) {
  const formId = `${useId()}-form`
  const { saving, create } = useActasSeguimiento()
  const [form, setForm] = useState(blankActaForm)
  const guardar = async () => { if (await guardarActa(create, numeroEmpleado, form)) onSaved() }
  return (
    <>
      <ActaForm formId={formId} form={form} onChange={setForm} onSubmit={() => void guardar()} />
      <Pie pie={pie} onCancel={onBack} saving={saving} onConfirm={() => void guardar()} />
    </>
  )
}

function CapturaDia({ config, numeroEmpleado, pie, onBack, onSaved }: CapturaProps & { config: RegistroPorDiaConfig }) {
  const formId = `${useId()}-form`
  const { saving, fetchByEmpleado, reloadByEmpleado, saveForEmpleadoDia } = useRegistrosPorDia(config)
  // Lo ya capturado de la persona: avisa si el día elegido ya tiene registro.
  const [records, setRecords] = useState<RegistroPorDia[]>([])
  useEffect(() => {
    let active = true
    void fetchByEmpleado(numeroEmpleado).then(data => { if (active) setRecords(data) })
    return () => { active = false }
  }, [fetchByEmpleado, numeroEmpleado])

  const captura = useCapturaPorDia({
    config, numeroEmpleado, records, saving, guardar: saveForEmpleadoDia, onSaved,
    onFailed: () => void reloadByEmpleado(numeroEmpleado).then(setRecords),
  })
  return (
    <>
      <RegistroPorDiaFields captura={captura} formId={formId} />
      <Pie pie={pie} onCancel={onBack} saving={saving} confirmLabel={captura.existing ? "Actualizar" : "Guardar"}
        onConfirm={() => void captura.save()} />
    </>
  )
}

/**
 * Captura de actas, incumplimientos, retardos y omisiones de Plantilla en un solo asistente,
 * abierto desde las acciones rápidas: número de empleado (muestra su nombre), tipo de registro y
 * la captura de ese tipo, con los mismos campos que su apartado en Registros. Al guardar vuelve al
 * inicio para registrar a otra persona; se cierra a mano.
 */
export function IncidenciasWizardDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const id = useId()
  const [paso, setPasoActual] = useState<Paso>("empleado")
  const [direccion, setDireccion] = useState(1)
  const [numero, setNumero] = useState("")
  const [busqueda, setBusqueda] = useState<Busqueda | null>(null)
  const [tipo, setTipo] = useState<TipoRegistro | null>(null)
  const [pie, setPie] = useState<HTMLDivElement | null>(null)

  const irA = (siguiente: Paso) => {
    setDireccion(ORDEN.indexOf(siguiente) > ORDEN.indexOf(paso) ? 1 : -1)
    setPasoActual(siguiente)
  }

  const reiniciar = () => {
    setNumero("")
    setBusqueda(null)
    setTipo(null)
  }

  // Cada apertura empieza en blanco.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setPasoActual("empleado")
      reiniciar()
    }
  }

  // Busca el número al dejar de escribir; una respuesta de un número anterior se descarta.
  useEffect(() => {
    if (!numero) return
    let vigente = true
    const espera = window.setTimeout(async () => {
      try {
        const nombre = await numeroEmpleadoEnUso("employees", numero)
        if (vigente) setBusqueda({ numero, nombre })
      } catch {
        if (vigente) setBusqueda({ numero, nombre: null, error: true })
      }
    }, ESPERA_MS)
    return () => { vigente = false; window.clearTimeout(espera) }
  }, [numero])

  const resultado = numero && busqueda?.numero === numero ? busqueda : null
  const buscando = Boolean(numero) && !resultado
  const noEncontrado = resultado !== null && resultado.nombre === null
  const nombre = resultado?.nombre ?? ""

  // Mientras busca no hay texto: solo el indicador dentro del campo Nombre.
  const mensaje = !numero || buscando ? null
    : resultado?.error ? "No se pudo buscar el número. Revisa tu conexión."
    : noEncontrado ? "Ese número no está en Plantilla."
    : null

  const aTipo = () => { if (nombre) irA("tipo") }
  const tipoElegido = TIPOS.find(opcion => opcion.value === tipo)
  // Guardado: de vuelta al número, listo para otra persona.
  const guardado = () => {
    irA("empleado")
    reiniciar()
  }

  const subtitulo = paso === "empleado" ? undefined
    : paso === "captura" && tipoElegido ? `${numero} · ${nombre} · ${tipoElegido.ariaLabel ?? tipoElegido.label}`
    : `${numero} · ${nombre}`

  const captura = (() => {
    if (paso !== "captura" || !tipo) return null
    const props: CapturaProps = { numeroEmpleado: numero, pie, onBack: () => irA("tipo"), onSaved: guardado }
    if (tipo === "acta") return <CapturaActa {...props} />
    const config = POR_DIA[tipo]
    return config ? <CapturaDia config={config} {...props} /> : null
  })()

  return (
    <ResponsiveShell open={open} onClose={onClose} size="md" title="Incidencias">
      <ModalHeader title="Incidencias" subtitle={subtitulo} onClose={onClose} />

      <ModalViews view={paso === "captura" ? `captura-${tipo}` : paso} direction={direccion} focusOnEnter={paso !== "empleado"}>
        {paso === "empleado" ? (
          <div>
            <div className="grid gap-4 sm:grid-cols-[8rem_minmax(0,1fr)]">
              <div className="min-w-0 space-y-2">
                <Label htmlFor={`${id}-numero`} className="whitespace-nowrap">No. empleado</Label>
                <EmployeeNumberInput
                  id={`${id}-numero`}
                  autoFocus
                  aria-label="Número de empleado"
                  value={numero}
                  aria-invalid={noEncontrado || undefined}
                  aria-describedby={mensaje ? `${id}-mensaje` : undefined}
                  onValueChange={setNumero}
                  onKeyDown={event => {
                    if (event.key !== "Enter") return
                    event.preventDefault()
                    aTipo()
                  }}
                />
              </div>
              <div className="min-w-0 space-y-2">
                <Label htmlFor={`${id}-nombre`}>Nombre</Label>
                <div className="relative">
                  <Input id={`${id}-nombre`} readOnly tabIndex={-1} value={nombre} placeholder="Se llena con el número"
                    aria-busy={buscando || undefined} className={buscando ? "pr-9" : undefined} />
                  {buscando && <Spinner className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />}
                </div>
              </div>
            </div>
            <p id={`${id}-mensaje`} aria-live="polite" className="mt-2 text-body-sm text-destructive empty:mt-0">
              {mensaje}
            </p>
          </div>
        ) : paso === "tipo" ? (
          <ChoiceToggle id={`${id}-tipo`} label="¿Qué vas a registrar?" value={tipo} options={TIPOS} onChange={setTipo} />
        ) : captura}
      </ModalViews>

      {paso === "empleado" ? (
        <ModalFooter onCancel={onClose} onConfirm={aTipo} confirmLabel="Siguiente" confirmDisabled={!nombre} />
      ) : paso === "tipo" ? (
        <ModalFooter onCancel={() => irA("empleado")} cancelLabel="Atrás" onConfirm={() => { if (tipo) irA("captura") }} confirmLabel="Siguiente" confirmDisabled={!tipo} />
      ) : (
        // La captura pone aquí su propio pie (Atrás y Guardar).
        <div ref={setPie} className="contents" />
      )}
    </ResponsiveShell>
  )
}
