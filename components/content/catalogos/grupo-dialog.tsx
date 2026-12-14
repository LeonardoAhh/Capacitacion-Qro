"use client"

import { useId, useState } from "react"
import { Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { ModalViews } from "@/components/ui/modal-views"
import { SaveStatus } from "@/components/ui/save-status"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import { useAutosave } from "@/lib/hooks/useAutosave"
import { notify } from "@/lib/notify"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import {
  actualizarGrupo, actualizarPuestoEvaluador, agregarEvaluador, crearGrupo, eliminarGrupo, quitarEvaluador,
  type DepartamentoAdmin, type EvaluadorAdmin, type GrupoAdmin, type Resultado,
} from "@/lib/catalogos/administrar"
import { PersonaPicker } from "./persona-picker"
import { SECTION_TITLE } from "@/components/ui/section-title"

const LIST = "divide-y rounded-md border"
const NOTE = "rounded-md border border-dashed px-3 py-4 text-center text-body-md text-muted-foreground"
/** Valor del select para el grupo general (department_id null). */
const GENERAL = "general"

function resultado(r: Resultado): boolean {
  if (!r.success) notify.error(r.error)
  return r.success
}

/**
 * Alta y edición de un grupo de evaluadores. El alta guarda con Guardar grupo; la edición se guarda
 * sola: el nombre al salir del campo o con Enter, el departamento al elegirlo y cada evaluador al
 * agregarlo, quitarlo o cambiar su puesto.
 */
export function GrupoDialog({ open, grupo, departamentos, siguienteOrden, onClose, onCambio }: {
  open: boolean
  /** Con grupo, el modal edita; sin él, da de alta. */
  grupo: GrupoAdmin | null
  departamentos: DepartamentoAdmin[]
  /** Posición de un grupo nuevo: al final de la lista. */
  siguienteOrden: number
  onClose: () => void
  onCambio: () => Promise<void> | void
}) {
  const nameId = useId()
  const deptId = useId()
  const listaId = useId()
  const [vista, setVista] = useState<"form" | "eliminar">("form")
  const [name, setName] = useState("")
  const [departamento, setDepartamento] = useState(GENERAL)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const autosave = useAutosave<{ name: string; departamento: string }>(async valor => {
    if (!grupo) return false
    const ok = resultado(await actualizarGrupo(grupo.id, { name: valor.name, department_id: valor.departamento === GENERAL ? null : valor.departamento }))
    if (ok) await onCambio()
    return ok
  }, 0)

  useAlCambiar(open, abierto => {
    if (!abierto) return
    setName(grupo?.name ?? "")
    setDepartamento(grupo?.department_id ?? GENERAL)
    setError(null)
    setVista("form")
    autosave.reset()
  })

  const guardar = (siguiente: { name: string; departamento: string }) => {
    if (!grupo) return
    if (!siguiente.name.trim()) { setError("Falta el nombre del grupo"); return }
    setError(null)
    autosave.schedule(siguiente)
  }

  const crear = async () => {
    if (!name.trim()) { setError("Falta el nombre del grupo"); notify.error("Falta el nombre del grupo"); return }
    setGuardando(true)
    const ok = resultado(await crearGrupo(name, departamento === GENERAL ? null : departamento, siguienteOrden))
    setGuardando(false)
    if (!ok) return
    notify.success("Grupo creado")
    await onCambio()
    onClose()
  }

  const cambiar = async (accion: () => Promise<Resultado>) => {
    setOcupado(true)
    const ok = resultado(await accion())
    if (ok) await onCambio()
    setOcupado(false)
    return ok
  }

  const eliminar = async () => {
    if (!grupo) return
    setGuardando(true)
    const ok = resultado(await eliminarGrupo(grupo.id))
    setGuardando(false)
    if (!ok) return
    notify.success("Grupo eliminado")
    await onCambio()
    onClose()
  }

  const close = () => {
    void autosave.flush()
    onClose()
  }

  const titulo = vista === "eliminar" ? "¿Eliminar grupo?" : grupo ? grupo.name : "Nuevo grupo"
  const subtitulo = grupo ? undefined : "Agrega un grupo de evaluadores"
  const ocupados = new Set(grupo?.evaluadores.flatMap(evaluador => evaluador.numero_empleado ? [evaluador.numero_empleado] : []) ?? [])

  return (
    <ResponsiveShell open={open} onClose={close} size={grupo ? "md" : "xs"} title={titulo} description={subtitulo}>
      <ModalHeader title={titulo} subtitle={subtitulo} onClose={close}
        aside={grupo && vista === "form" ? <SaveStatus status={error ? "error" : autosave.status} error={error ?? undefined} /> : undefined} />

      <ModalViews view={vista} direction={vista === "eliminar" ? 1 : -1} focusOnEnter={vista === "eliminar"}>
        {vista === "eliminar" ? (
          <p className="text-body-md text-muted-foreground">
            Se eliminará el grupo «{grupo?.name}» con sus evaluadores. Las evaluaciones ya hechas conservan su evaluador. No se puede deshacer.
          </p>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="min-w-0 space-y-2">
                <Label htmlFor={nameId}>Nombre del grupo</Label>
                <Input id={nameId} placeholder="Ej. Producción" value={name} onChange={event => setName(event.target.value)}
                  onBlur={grupo && name.trim() !== grupo.name ? () => guardar({ name, departamento }) : undefined}
                  onKeyDown={event => {
                    if (event.key !== "Enter") return
                    if (grupo) { if (name.trim() !== grupo.name) guardar({ name, departamento }) }
                    else void crear()
                  }}
                  aria-invalid={Boolean(error) || undefined} />
              </div>
              <div className="min-w-0 space-y-2">
                <Label id={deptId}>Evalúa a</Label>
                <Select value={departamento} onValueChange={value => {
                  setDepartamento(value)
                  guardar({ name, departamento: value })
                }}>
                  <SelectTrigger aria-labelledby={deptId}><SelectValue /></SelectTrigger>
                  <SelectContent matchTriggerWidth className="max-h-60">
                    <SelectItem value={GENERAL}>Todos los departamentos</SelectItem>
                    {departamentos.map(d => <SelectItem key={d.id} value={d.id}>{nombrePropio(d.name)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <p className="text-body-sm text-muted-foreground">
              Al evaluar, primero se ofrecen los grupos del departamento de la persona y después los que evalúan a todos.
            </p>

            {grupo && (
              <section className="space-y-3" aria-labelledby={listaId}>
                <div className="space-y-1">
                  <h3 id={listaId} className={SECTION_TITLE}>Evaluadores</h3>
                  <p className="text-body-sm text-muted-foreground">El puesto es con el que firman las evaluaciones nuevas.</p>
                </div>
                {grupo.evaluadores.length === 0
                  ? <p className={NOTE}>Aún no tiene evaluadores.</p>
                  : <ul aria-label="Evaluadores del grupo" className={LIST}>
                      {grupo.evaluadores.map(evaluador => (
                        <EvaluadorRow key={evaluador.id} evaluador={evaluador} disabled={ocupado}
                          onPuesto={puesto => cambiar(() => actualizarPuestoEvaluador(evaluador.id, puesto))}
                          onQuitar={async () => await notify.confirm({
                            title: "¿Quitar evaluador?",
                            description: `«${nombrePropio(evaluador.nombre)}» sale del grupo. Las evaluaciones ya hechas conservan su evaluador.`,
                            confirmLabel: "Quitar",
                            tone: "destructive",
                          }) && cambiar(() => quitarEvaluador(evaluador.id))} />
                      ))}
                    </ul>}
                <PersonaPicker etiqueta="evaluador" ocupados={ocupados} disabled={ocupado}
                  onAgregar={(persona, empleado) => cambiar(() => agregarEvaluador(grupo.id, persona, empleado?.puesto ?? null))} />
              </section>
            )}
          </div>
        )}
      </ModalViews>

      {vista === "eliminar" ? (
        <ModalFooter onCancel={() => setVista("form")} cancelLabel="Atrás" onConfirm={() => void eliminar()}
          confirmLabel="Eliminar" confirmVariant="destructive" saving={guardando} />
      ) : grupo ? (
        <ModalFooter secondaryAction={{ label: "Eliminar", icon: <Trash2 aria-hidden="true" />, onClick: () => setVista("eliminar"), variant: "ghost", destructive: true }} />
      ) : (
        <ModalFooter onCancel={close} onConfirm={() => void crear()} saving={guardando} confirmLabel="Guardar grupo" />
      )}
    </ResponsiveShell>
  )
}

/** Evaluador con su puesto editable (se guarda al salir del campo o con Enter) y botón para quitarlo. */
function EvaluadorRow({ evaluador, disabled, onPuesto, onQuitar }: {
  evaluador: EvaluadorAdmin
  disabled: boolean
  onPuesto: (puesto: string) => Promise<boolean>
  onQuitar: () => Promise<boolean>
}) {
  const puestoId = useId()
  const [puesto, setPuesto] = useState(evaluador.puesto ?? "")
  useAlCambiar(evaluador.puesto, valor => setPuesto(valor ?? ""))

  const guardar = async () => {
    if (puesto.trim().toLocaleUpperCase("es-MX") === (evaluador.puesto ?? "")) return
    if (!(await onPuesto(puesto))) setPuesto(evaluador.puesto ?? "")
  }

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1.5 px-3 py-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
      <span className="min-w-0">
        <span className="block truncate text-label-sm text-foreground">{nombrePropio(evaluador.nombre)}</span>
        <span className="block truncate text-body-sm text-muted-foreground">{evaluador.numero_empleado ? `#${evaluador.numero_empleado}` : "Otra planta"}</span>
      </span>
      <Button type="button" variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive sm:order-last"
        disabled={disabled} onClick={() => void onQuitar()} aria-label={`Quitar a ${nombrePropio(evaluador.nombre)} del grupo`}>
        <Trash2 aria-hidden="true" />
      </Button>
      <div className="col-span-2 min-w-0 sm:col-span-1">
        <Label htmlFor={puestoId} className="sr-only">Puesto de {nombrePropio(evaluador.nombre)}</Label>
        <Input id={puestoId} placeholder="Puesto con el que firma" value={puesto} disabled={disabled}
          onChange={event => setPuesto(event.target.value)} onBlur={() => void guardar()}
          onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur() } }} />
      </div>
    </li>
  )
}
