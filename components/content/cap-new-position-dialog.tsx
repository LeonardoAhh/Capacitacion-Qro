"use client"

import { useId, useState } from "react"
import { Trash2 } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { ModalViews } from "@/components/ui/modal-views"
import { SaveStatus } from "@/components/ui/save-status"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { Department, Position } from "@/lib/hooks"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import { useAutosave } from "@/lib/hooks/useAutosave"
import { notify } from "@/lib/notify"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { getTipoDesempenoByPuesto, TIPO_LABEL, type TipoDesempeno } from "@/lib/catalogos/desempeno"

export interface CapNewPositionDialogProps {
  open: boolean
  saving: boolean
  departments: Department[]
  /** Nombres de los demás puestos (en mayúsculas), para no repetir uno al crear o renombrar. */
  nombresOcupados?: ReadonlySet<string>
  /** Con puesto, el modal edita con autoguardado: parte de su nombre y departamento. */
  position?: Position | null
  /** Empleados con este puesto: al renombrarlo pasan al nombre nuevo, y se avisa cuántos. */
  empleadosConPuesto?: number
  onClose: () => void
  /** Alta: Guardar puesto en el pie. */
  onSave: (name: string, departmentId: string, tipo: TipoDesempeno) => void
  /** Edición: cada cambio se guarda solo; `true` si se guardó. */
  onAutosave?: (name: string, departmentId: string, tipo: TipoDesempeno) => Promise<boolean>
  /** Edición: Eliminar en el pie y su confirmación dentro del mismo modal (como la ficha de Plantilla). */
  onDelete?: () => Promise<boolean>
}

const clave = (nombre: string) => nombre.trim().toLocaleUpperCase("es-MX")
const TIPOS = Object.keys(TIPO_LABEL) as TipoDesempeno[]

/**
 * Alta y edición de un puesto del catálogo. El alta guarda con Guardar puesto; la edición se guarda
 * sola, como la ficha de Plantilla: el departamento al elegirlo y el nombre al salir del campo o con
 * Enter (no mientras se escribe: un nombre a medias podría ser el de otro puesto y, al renombrar,
 * mezclar a sus empleados).
 */
export function CapNewPositionDialog({
  open, saving, departments, nombresOcupados, position = null, empleadosConPuesto = 0, onClose, onSave, onAutosave, onDelete,
}: CapNewPositionDialogProps) {
  const nameId = useId()
  const departmentId = useId()
  const tipoId = useId()
  const [vista, setVista] = useState<"form" | "eliminar">("form")
  const [eliminando, setEliminando] = useState(false)
  const [name, setName] = useState("")
  const [deptId, setDeptId] = useState("")
  // Vacío = aún sin elegir: se muestra y se guarda el que se deduce del nombre.
  const [tipoElegido, setTipoElegido] = useState<TipoDesempeno | "">("")
  const [error, setError] = useState<string | null>(null)
  const editando = Boolean(position && onAutosave)
  const tipo: TipoDesempeno = tipoElegido || getTipoDesempenoByPuesto(name)
  const autosave = useAutosave<{ name: string; deptId: string; tipo: TipoDesempeno }>(
    value => onAutosave ? onAutosave(value.name, value.deptId, value.tipo) : Promise.resolve(false),
    0,
  )

  useAlCambiar(open, abierto => {
    if (!abierto) return
    setName(position?.name ?? "")
    setDeptId(position?.department_id ?? "")
    setTipoElegido(position?.tipo_desempeno ?? "")
    setError(null)
    setVista("form")
    autosave.reset()
  })

  /** Mensaje si el nombre no se puede usar; null si sirve. */
  const problemaNombre = (valor: string) => {
    if (!valor.trim()) return "Falta el nombre del puesto"
    if (clave(valor) !== clave(position?.name ?? "") && nombresOcupados?.has(clave(valor))) return "Ya existe un puesto con ese nombre"
    return null
  }

  // Edición: guarda lo que hay si el nombre es válido.
  const guardarCambios = (siguiente: { name: string; deptId: string; tipo: TipoDesempeno }) => {
    const problema = problemaNombre(siguiente.name)
    setError(problema)
    if (problema) { autosave.reset(); return }
    autosave.schedule(siguiente)
  }

  const guardarNombre = () => {
    if (clave(name) === clave(position?.name ?? "") && !error) return
    guardarCambios({ name, deptId, tipo })
  }

  const handleConfirm = () => {
    const problema = problemaNombre(name) ?? (deptId ? null : "Falta el departamento")
    if (problema) { setError(problema); notify.error(problema); return }
    setError(null)
    onSave(name, deptId, tipo)
  }

  const close = () => {
    // Lo pendiente se guarda al cerrar.
    void autosave.flush()
    onClose()
  }

  const confirmarEliminar = async () => {
    if (!onDelete || eliminando) return
    setEliminando(true)
    await onDelete()
    setEliminando(false)
  }

  const titulo = vista === "eliminar" ? "¿Eliminar puesto?" : position ? nombrePropio(position.name) : "Nuevo puesto"
  const subtitulo = position ? undefined : "Agrega un puesto al catálogo"
  const renombra = Boolean(position) && name.trim() !== "" && clave(name) !== clave(position?.name ?? "")

  return (
    <ResponsiveShell open={open} onClose={close} size="xs" title={titulo} description={subtitulo}>
      <ModalHeader title={titulo} subtitle={subtitulo} onClose={close}
        aside={editando && vista === "form" ? <SaveStatus status={error ? "error" : autosave.status} error={error ?? undefined} /> : undefined} />

      <ModalViews view={vista} direction={vista === "eliminar" ? 1 : -1} focusOnEnter={vista === "eliminar"}>
        {vista === "eliminar" ? (
          <p className="text-body-md text-muted-foreground">
            Se eliminará {position ? `«${nombrePropio(position.name)}»` : "el puesto"} con sus cursos requeridos. No se puede deshacer.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="min-w-0 space-y-2">
              <Label htmlFor={nameId}>Nombre del puesto</Label>
              <Input
                id={nameId}
                placeholder="Ej. Operador de producción"
                value={name}
                onChange={event => setName(event.target.value)}
                onBlur={editando ? guardarNombre : undefined}
                onKeyDown={event => {
                  if (event.key !== "Enter") return
                  if (editando) guardarNombre()
                  else handleConfirm()
                }}
                aria-invalid={Boolean(error?.includes("nombre")) || undefined}
              />
            </div>
            <div className="min-w-0 space-y-2">
              <Label id={departmentId}>Departamento</Label>
              <Select value={deptId} onValueChange={value => {
                setDeptId(value)
                if (editando) guardarCambios({ name, deptId: value, tipo })
              }}>
                <SelectTrigger aria-labelledby={departmentId} aria-invalid={error === "Falta el departamento" || undefined}>
                  <SelectValue placeholder="Selecciona departamento" />
                </SelectTrigger>
                <SelectContent matchTriggerWidth>
                  {departments.map(d => <SelectItem key={d.id} value={d.id}>{nombrePropio(d.name)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-0 space-y-2">
              <Label id={tipoId}>Tipo de evaluación</Label>
              <Select value={tipo} onValueChange={value => {
                const siguiente = value as TipoDesempeno
                setTipoElegido(siguiente)
                if (editando) guardarCambios({ name, deptId, tipo: siguiente })
              }}>
                <SelectTrigger aria-labelledby={tipoId}><SelectValue /></SelectTrigger>
                <SelectContent matchTriggerWidth>
                  {TIPOS.map(valor => <SelectItem key={valor} value={valor}>{TIPO_LABEL[valor]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {renombra && empleadosConPuesto > 0 && (
              <p role="status" className="rounded-md bg-muted p-3 text-body-sm text-muted-foreground">
                {empleadosConPuesto === 1 ? "El empleado con este puesto pasará" : `Los ${empleadosConPuesto} empleados con este puesto pasarán`} al nombre nuevo y conservarán sus cursos requeridos.
              </p>
            )}
          </div>
        )}
      </ModalViews>

      {vista === "eliminar" ? (
        <ModalFooter onCancel={() => setVista("form")} cancelLabel="Atrás" onConfirm={() => void confirmarEliminar()}
          confirmLabel="Eliminar" confirmVariant="destructive" saving={eliminando} />
      ) : editando ? (
        // Como la ficha de Plantilla: sin Guardar; solo Eliminar a la izquierda.
        onDelete && <ModalFooter secondaryAction={{ label: "Eliminar", icon: <Trash2 aria-hidden="true" />, onClick: () => setVista("eliminar"), variant: "ghost", destructive: true }} />
      ) : (
        <ModalFooter onCancel={close} onConfirm={handleConfirm} saving={saving} confirmLabel="Guardar puesto" />
      )}
    </ResponsiveShell>
  )
}
