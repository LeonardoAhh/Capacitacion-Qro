"use client"

import { useId, useState } from "react"
import { Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { ModalViews } from "@/components/ui/modal-views"
import { SaveStatus } from "@/components/ui/save-status"
import { EmployeeLine } from "@/components/content/desempeno/evaluator-people"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import { useAutosave } from "@/lib/hooks/useAutosave"
import { notify } from "@/lib/notify"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import {
  agregarJefe, crearArea, crearDepartamento, eliminarArea, eliminarDepartamento, quitarJefe, renombrarArea, renombrarDepartamento,
  type AreaAdmin, type DepartamentoAdmin, type Resultado,
} from "@/lib/catalogos/administrar"
import { PersonaPicker } from "./persona-picker"
import { SECTION_TITLE } from "@/components/ui/section-title"

const LIST = "divide-y rounded-md border"
const ROW = "flex min-h-(--control-height) items-center justify-between gap-3 px-3 py-1.5"
const NOTE = "rounded-md border border-dashed px-3 py-4 text-center text-body-md text-muted-foreground"

const clave = (nombre: string) => nombre.trim().toLocaleUpperCase("es-MX")

/** Avisa el error y dice si salió bien. */
function resultado(r: Resultado): boolean {
  if (!r.success) notify.error(r.error)
  return r.success
}

/**
 * Alta y edición de un departamento. El alta guarda con Guardar departamento; la edición se guarda
 * sola, como Puestos: el nombre al salir del campo o con Enter (el renombre pasa en cascada a
 * empleados y demás registros), y áreas y jefes al agregarlos o quitarlos.
 */
export function DepartamentoDialog({ open, departamento, onClose, onCambio }: {
  open: boolean
  /** Con departamento, el modal edita; sin él, da de alta. */
  departamento: DepartamentoAdmin | null
  onClose: () => void
  /** Después de cada cambio guardado: vuelve a leer el catálogo. */
  onCambio: () => Promise<void> | void
}) {
  const nameId = useId()
  const areaId = useId()
  const [vista, setVista] = useState<"form" | "eliminar">("form")
  const [name, setName] = useState("")
  const [nuevaArea, setNuevaArea] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const autosave = useAutosave<string>(async valor => {
    if (!departamento) return false
    const ok = resultado(await renombrarDepartamento(departamento.id, valor))
    if (ok) await onCambio()
    return ok
  }, 0)

  useAlCambiar(open, abierto => {
    if (!abierto) return
    setName(departamento?.name ?? "")
    setNuevaArea("")
    setError(null)
    setVista("form")
    autosave.reset()
  })

  const guardarNombre = () => {
    if (!departamento) return
    if (!name.trim()) { setError("Falta el nombre del departamento"); return }
    setError(null)
    if (clave(name) !== departamento.name) autosave.schedule(name)
  }

  const crear = async () => {
    if (!name.trim()) { setError("Falta el nombre del departamento"); notify.error("Falta el nombre del departamento"); return }
    setGuardando(true)
    const ok = resultado(await crearDepartamento(name))
    setGuardando(false)
    if (!ok) return
    notify.success("Departamento creado")
    await onCambio()
    onClose()
  }

  /** Cambios de áreas y jefes: uno a la vez. */
  const cambiar = async (accion: () => Promise<Resultado>) => {
    setOcupado(true)
    const ok = resultado(await accion())
    if (ok) await onCambio()
    setOcupado(false)
    return ok
  }

  const agregarArea = async () => {
    if (!departamento || !nuevaArea.trim()) return
    if (await cambiar(() => crearArea(departamento.id, nuevaArea))) setNuevaArea("")
  }

  const eliminar = async () => {
    if (!departamento) return
    setGuardando(true)
    const ok = resultado(await eliminarDepartamento(departamento))
    setGuardando(false)
    if (!ok) return
    notify.success("Departamento eliminado")
    await onCambio()
    onClose()
  }

  const close = () => {
    void autosave.flush()
    onClose()
  }

  const titulo = vista === "eliminar" ? "¿Eliminar departamento?" : departamento ? nombrePropio(departamento.name) : "Nuevo departamento"
  const subtitulo = departamento ? undefined : "Agrega un departamento al catálogo"
  const ocupados = new Set(departamento?.jefes.flatMap(jefe => jefe.numero_empleado ? [jefe.numero_empleado] : []) ?? [])

  return (
    <ResponsiveShell open={open} onClose={close} size={departamento ? "md" : "xs"} title={titulo} description={subtitulo}>
      <ModalHeader title={titulo} subtitle={subtitulo} onClose={close}
        aside={departamento && vista === "form" ? <SaveStatus status={error ? "error" : autosave.status} error={error ?? undefined} /> : undefined} />

      <ModalViews view={vista} direction={vista === "eliminar" ? 1 : -1} focusOnEnter={vista === "eliminar"}>
        {vista === "eliminar" ? (
          <p className="text-body-md text-muted-foreground">
            Se eliminará {departamento ? `«${nombrePropio(departamento.name)}»` : "el departamento"} con sus áreas y jefes. No se puede deshacer.
          </p>
        ) : (
          <div className="space-y-6">
            <div className="min-w-0 space-y-2">
              <Label htmlFor={nameId}>Nombre del departamento</Label>
              <Input id={nameId} placeholder="Ej. Producción" value={name} onChange={event => setName(event.target.value)}
                onBlur={departamento ? guardarNombre : undefined}
                onKeyDown={event => {
                  if (event.key !== "Enter") return
                  if (departamento) guardarNombre()
                  else void crear()
                }}
                aria-invalid={Boolean(error) || undefined} />
              {departamento && clave(name) !== departamento.name && name.trim() !== "" && (
                <p className="text-body-sm text-muted-foreground">Empleados, exámenes, cuentas y hallazgos con este departamento pasarán al nombre nuevo.</p>
              )}
            </div>

            {departamento && (
              <>
                <section className="space-y-3" aria-labelledby={`${areaId}-titulo`}>
                  <h3 id={`${areaId}-titulo`} className={SECTION_TITLE}>Áreas</h3>
                  {departamento.areas.length === 0
                    ? <p className={NOTE}>Aún no tiene áreas.</p>
                    : <ul aria-label="Áreas del departamento" className={LIST}>
                        {departamento.areas.map(area => (
                          <AreaRow key={area.id} area={area} disabled={ocupado}
                            onRenombrar={nombre => cambiar(() => renombrarArea(area.id, nombre))}
                            onEliminar={async () => await notify.confirm({
                              title: "¿Eliminar área?",
                              description: `Se eliminará «${nombrePropio(area.name)}» de ${nombrePropio(departamento.name)}. No se puede deshacer.`,
                              confirmLabel: "Eliminar",
                              tone: "destructive",
                            }) && cambiar(() => eliminarArea(area, departamento.name))} />
                        ))}
                      </ul>}
                  <div className="flex gap-2">
                    <Input aria-label="Nueva área" placeholder="Nueva área" value={nuevaArea} onChange={event => setNuevaArea(event.target.value)}
                      onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); void agregarArea() } }} />
                    <Button type="button" variant="outline" className="shrink-0" disabled={ocupado || !nuevaArea.trim()} onClick={() => void agregarArea()}>
                      <Plus aria-hidden="true" />Agregar
                    </Button>
                  </div>
                </section>

                <section className="space-y-3" aria-labelledby={`${areaId}-jefes`}>
                  <div className="space-y-1">
                    <h3 id={`${areaId}-jefes`} className={SECTION_TITLE}>Jefes</h3>
                    <p className="text-body-sm text-muted-foreground">El primero es el jefe directo en Plantilla. También son los responsables en DNC y hallazgos.</p>
                  </div>
                  {departamento.jefes.length === 0
                    ? <p className={NOTE}>Aún no tiene jefes.</p>
                    : <ul aria-label="Jefes del departamento" className={LIST}>
                        {departamento.jefes.map(jefe => (
                          <li key={jefe.id} className={ROW}>
                            {jefe.numero_empleado
                              ? <EmployeeLine nombre={jefe.nombre} numero={jefe.numero_empleado} />
                              : <span className="min-w-0">
                                  <span className="block truncate text-label-sm text-foreground">{nombrePropio(jefe.nombre)}</span>
                                  <span className="block truncate text-body-sm text-muted-foreground">Otra planta</span>
                                </span>}
                            <Button type="button" variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive"
                              disabled={ocupado} onClick={() => void cambiar(() => quitarJefe(jefe.id))} aria-label={`Quitar a ${nombrePropio(jefe.nombre)} como jefe`}>
                              <Trash2 aria-hidden="true" />
                            </Button>
                          </li>
                        ))}
                      </ul>}
                  <PersonaPicker etiqueta="jefe" ocupados={ocupados} disabled={ocupado}
                    onAgregar={persona => cambiar(() => agregarJefe(departamento.id, persona))} />
                </section>
              </>
            )}
          </div>
        )}
      </ModalViews>

      {vista === "eliminar" ? (
        <ModalFooter onCancel={() => setVista("form")} cancelLabel="Atrás" onConfirm={() => void eliminar()}
          confirmLabel="Eliminar" confirmVariant="destructive" saving={guardando} />
      ) : departamento ? (
        <ModalFooter secondaryAction={{ label: "Eliminar", icon: <Trash2 aria-hidden="true" />, onClick: () => setVista("eliminar"), variant: "ghost", destructive: true }} />
      ) : (
        <ModalFooter onCancel={close} onConfirm={() => void crear()} saving={guardando} confirmLabel="Guardar departamento" />
      )}
    </ResponsiveShell>
  )
}

/** Área con su nombre editable (se guarda al salir del campo o con Enter) y botón para eliminarla. */
function AreaRow({ area, disabled, onRenombrar, onEliminar }: {
  area: AreaAdmin
  disabled: boolean
  onRenombrar: (nombre: string) => Promise<boolean>
  onEliminar: () => Promise<boolean>
}) {
  const [valor, setValor] = useState(area.name)
  useAlCambiar(area.name, setValor)

  const guardar = async () => {
    if (!valor.trim()) { setValor(area.name); return }
    if (clave(valor) === area.name) return
    if (!(await onRenombrar(valor))) setValor(area.name)
  }

  return (
    <li className={`${ROW} gap-2`}>
      <Input aria-label={`Nombre del área ${nombrePropio(area.name)}`} value={valor} disabled={disabled}
        onChange={event => setValor(event.target.value)} onBlur={() => void guardar()}
        onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur() } }} />
      <Button type="button" variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive"
        disabled={disabled} onClick={() => void onEliminar()} aria-label={`Eliminar el área ${nombrePropio(area.name)}`}>
        <Trash2 aria-hidden="true" />
      </Button>
    </li>
  )
}
