"use client"

import { useState } from "react"
import { ChevronDown } from "lucide-react"
import { InlineError } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DateTextInput } from "@/components/ui/date-text-input"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Field } from "@/components/ui/field"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { FichaLateral } from "./ficha-lateral"
import { ModalViews } from "@/components/ui/modal-views"
import { cn } from "@/lib/utils"
import {
  KANBAN_COLUMNAS, limpiarAlEscribir, normalizarTarjeta, normalizarTexto, KANBAN_PRIORIDADES, KANBAN_REPETICIONES, KANBAN_TIPOS, MAX_COLABORADORES, TIPOS_POR_TABLERO, MAX_DESCRIPCION, MAX_TITULO, validarContenido, validarTarjeta,
  type DatosTarjeta, type KanbanEstado, type KanbanMiembro, type KanbanPrioridad, type KanbanRepeticion, type KanbanTipo,
} from "@/lib/kanban"
import { describeSupabaseError } from "@/lib/supabase/errors"

/** Alta de una tarjeta en 2 pasos; editar es la ficha (KanbanCardRecord). */
interface KanbanCardDialogProps {
  /** Columna inicial para tarjetas nuevas. */
  estadoInicial: KanbanEstado
  /** Datos de partida para una tarjeta nueva (desde otro módulo). */
  base?: DatosTarjeta | null
  miembros: KanbanMiembro[]
  /** Tipos que se pueden elegir (los del tablero). */
  tipos?: readonly KanbanTipo[]
  onClose: () => void
  onSave: (datos: DatosTarjeta) => Promise<void>
  /** Prueba (Reclutamiento): en la ficha junto al tablero (FichaLateral) en lugar del modal. */
  enFicha?: boolean
  /** Solo con enFicha: false la encoge sin desmontarla. */
  open?: boolean
}

const SIN_ASIGNAR = "sin-asignar"
type Paso = 1 | 2
// Campo que recibe el foco al entrar a cada paso.
const PRIMER_CAMPO: Record<Paso, string> = { 1: "kanban-titulo", 2: "kanban-estado" }


interface ColaboradoresFieldProps {
  miembros: KanbanMiembro[]
  responsableId: string | null
  value: string[]
  onChange: (value: string[]) => void
}

/** Selección múltiple compacta: el disparador resume a quiénes se eligió. */
function ColaboradoresField({ miembros, responsableId, value, onChange }: ColaboradoresFieldProps) {
  const opciones = miembros.filter(miembro => miembro.user_id !== responsableId)
  const elegidos = opciones.filter(miembro => value.includes(miembro.user_id))
  const resumen = elegidos.length === 0 ? "Sin colaboradores"
    : elegidos.length <= 2 ? elegidos.map(miembro => miembro.nombre).join(", ")
    : `${elegidos.length} personas`
  const lleno = value.length >= MAX_COLABORADORES

  return (
    <Field label={<>Colaboradores <span className="font-normal text-muted-foreground">(opcional)</span></>} id="kanban-colaboradores">
      <Popover>
        <PopoverTrigger asChild>
          <Button id="kanban-colaboradores" type="button" variant="outline" disabled={!opciones.length}
            className="w-full justify-between px-3 font-normal">
            <span className={cn("truncate", !elegidos.length && "text-muted-foreground")}>{resumen}</span>
            <ChevronDown className="text-muted-foreground" aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="max-h-60 w-[var(--radix-popover-trigger-width)] overflow-y-auto p-1">
          <ul aria-label="Colaboradores" className="grid">
            {opciones.map(miembro => {
              const checked = value.includes(miembro.user_id)
              const id = `kanban-colaborador-${miembro.user_id}`
              return (
                <li key={miembro.user_id}>
                  <label htmlFor={id}
                    className="flex min-h-(--menu-item-height) cursor-pointer items-center gap-3 rounded-md px-2 text-body-md text-foreground transition-colors hover:bg-row-hover has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50">
                    <Checkbox id={id} checked={checked} disabled={!checked && lleno}
                      onCheckedChange={next => onChange(next === true
                        ? [...value, miembro.user_id]
                        : value.filter(item => item !== miembro.user_id))} />
                    <span className="truncate">{miembro.nombre}</span>
                  </label>
                </li>
              )
            })}
          </ul>
        </PopoverContent>
      </Popover>
    </Field>
  )
}

type ActualizarTarjeta = <K extends keyof DatosTarjeta>(field: K, value: DatosTarjeta[K]) => void

/**
 * Contenido de la tarjeta: tipo, título y descripción. Lo comparten el alta y la ficha. Una vacante
 * no cambia de tipo: va ligada a su puesto de la plantilla.
 */
export function KanbanContenidoFields({ form, update, invalid, tipos = TIPOS_POR_TABLERO.general }: {
  form: DatosTarjeta
  update: ActualizarTarjeta
  invalid: boolean
  tipos?: readonly KanbanTipo[]
}) {
  // El tipo actual siempre aparece, aunque el tablero ya no lo ofrezca (un recordatorio viejo en Reclutamiento).
  const opciones = KANBAN_TIPOS.filter(opcion => form.tipo === "vacante" ? opcion.tipo === "vacante" : tipos.includes(opcion.tipo) || opcion.tipo === form.tipo)
  return (
    <>
      {/* Con una sola opción (una vacante) no hay nada que elegir: no se muestra. */}
      {opciones.length > 1 && <div role="group" aria-labelledby="kanban-tipo-label" className="grid gap-2">
        <p id="kanban-tipo-label" className="text-label-sm text-foreground">Tipo</p>
        <RadioGroup value={form.tipo} onValueChange={value => update("tipo", value as KanbanTipo)}
          aria-labelledby="kanban-tipo-label" className="grid grid-cols-2 gap-2">
          {opciones.map(opcion => (
            <label key={opcion.tipo} htmlFor={`kanban-tipo-${opcion.tipo}`}
              className="flex min-h-(--control-height) cursor-pointer items-center gap-3 rounded-md border border-border px-3 text-body-md text-foreground transition-colors hover:bg-row-hover has-[[data-state=checked]]:border-primary">
              <RadioGroupItem id={`kanban-tipo-${opcion.tipo}`} value={opcion.tipo} />
              {opcion.label}
            </label>
          ))}
        </RadioGroup>
      </div>}

      <Field label="Título">
        <Input id="kanban-titulo" value={form.titulo} maxLength={MAX_TITULO} autoComplete="off"
          aria-invalid={invalid}
          onChange={event => update("titulo", limpiarAlEscribir(event.target.value))}
          onBlur={event => update("titulo", normalizarTexto(event.target.value))} />
      </Field>

      <Field label={<>Descripción <span className="font-normal text-muted-foreground">(opcional)</span></>}>
        <Textarea id="kanban-descripcion" rows={2} className="min-h-(--control-height) resize-none field-sizing-content"
          value={form.descripcion} maxLength={MAX_DESCRIPCION}
          onChange={event => update("descripcion", limpiarAlEscribir(event.target.value, true))}
          onBlur={event => update("descripcion", normalizarTexto(event.target.value, true))} />
      </Field>
    </>
  )
}

/** Seguimiento de la tarjeta: estado, prioridad, personas, fechas y repetición. Lo comparten el alta y la ficha. */
export function KanbanSeguimientoFields({ form, update, miembros, invalid }: {
  form: DatosTarjeta
  update: ActualizarTarjeta
  miembros: KanbanMiembro[]
  invalid: boolean
}) {
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {/* Una responsabilidad no avanza de columna: no tiene estado que elegir. */}
        {form.tipo !== "responsabilidad" && <Field label="Estado" id="kanban-estado">
          <Select value={form.estado} onValueChange={value => update("estado", value as KanbanEstado)}>
            <SelectTrigger id="kanban-estado"><SelectValue /></SelectTrigger>
            <SelectContent>
              {KANBAN_COLUMNAS.map(columna => <SelectItem key={columna.estado} value={columna.estado}>{columna.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>}
        <Field label="Prioridad" id="kanban-prioridad">
          <Select value={form.prioridad} onValueChange={value => update("prioridad", value as KanbanPrioridad)}>
            <SelectTrigger id="kanban-prioridad"><SelectValue /></SelectTrigger>
            <SelectContent>
              {KANBAN_PRIORIDADES.map(item => <SelectItem key={item.prioridad} value={item.prioridad}>{item.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Responsable" id="kanban-responsable">
          <Select value={form.responsable_id ?? SIN_ASIGNAR}
            onValueChange={value => update("responsable_id", value === SIN_ASIGNAR ? null : value)}>
            <SelectTrigger id="kanban-responsable"><SelectValue /></SelectTrigger>
            <SelectContent className="max-h-60">
              <SelectItem value={SIN_ASIGNAR}>Sin asignar</SelectItem>
              {miembros.map(miembro => <SelectItem key={miembro.user_id} value={miembro.user_id}>{miembro.nombre}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>

        <ColaboradoresField miembros={miembros} responsableId={form.responsable_id}
          value={form.colaboradores.filter(id => id !== form.responsable_id)}
          onChange={value => update("colaboradores", value)} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={<>Inicio <span className="font-normal text-muted-foreground">(opcional)</span></>}>
          <DateTextInput id="kanban-inicio" value={form.fecha_inicio ?? ""}
            onValueChange={fecha => update("fecha_inicio", fecha || null)} />
        </Field>
        <Field label={<>Fecha límite <span className="font-normal text-muted-foreground">(opcional)</span></>}>
          <DateTextInput id="kanban-limite" value={form.fecha_limite ?? ""}
            aria-invalid={invalid}
            onValueChange={fecha => update("fecha_limite", fecha || null)} />
        </Field>
      </div>

      {form.tipo === "recordatorio" && (
        <Field label="Repetir" id="kanban-repeticion" hint={form.repeticion !== "ninguna" && "Al concluir, se programa el siguiente automáticamente."}>
          <Select value={form.repeticion} onValueChange={value => update("repeticion", value as KanbanRepeticion)}>
            <SelectTrigger id="kanban-repeticion"><SelectValue /></SelectTrigger>
            <SelectContent>
              {KANBAN_REPETICIONES.map(item => <SelectItem key={item.repeticion} value={item.repeticion}>{item.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
      )}
    </div>
  )
}

export function KanbanCardDialog({ estadoInicial, base = null, miembros, tipos, onClose, onSave, enFicha = false, open = true }: KanbanCardDialogProps) {
  const [form, setForm] = useState<DatosTarjeta>(base ?? {
    tipo: "actividad",
    estado: estadoInicial,
    prioridad: "media",
    responsable_id: null,
    titulo: "",
    descripcion: "",
    fecha_inicio: null,
    fecha_limite: null,
    repeticion: "ninguna",
    colaboradores: [],
  })
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [step, setStep] = useState<Paso>(1)
  const title = "Nueva tarjeta"

  function update<K extends keyof DatosTarjeta>(field: K, value: DatosTarjeta[K]) {
    setForm(current => ({ ...current, [field]: value }))
    setError(null)
  }

  function goTo(next: Paso) {
    setError(null)
    setStep(next)
  }

  function handleContinue() {
    const datos = normalizarTarjeta(form)
    setForm(datos)
    const message = validarContenido(datos)
    if (message) {
      setError(message)
      return
    }
    goTo(2)
  }

  async function handleSave() {
    const datos = normalizarTarjeta(form)
    setForm(datos)
    const message = validarTarjeta(datos)
    if (message) {
      setError(message)
      return
    }
    setSaving(true)
    try {
      await onSave(datos)
    } catch (cause) {
      setError(describeSupabaseError(cause, "No se pudo guardar la tarjeta"))
    } finally {
      setSaving(false)
    }
  }

  const contenido = (
    <>
      {/* Asistente en el mismo modal: el paso vive en el encabezado y cada vista entra deslizándose (ModalViews).
          Al abrir, el foco va al título del modal; al cambiar de paso, a su primer campo. */}
      <form className="flex min-h-0 flex-1 flex-col"
        onSubmit={event => {
          event.preventDefault()
          if (step === 1) handleContinue()
          else void handleSave()
        }}>
        <ModalViews view={`paso-${step}`} direction={step === 2 ? 1 : -1} focusOnEnter={false}
          onEnter={() => document.getElementById(PRIMER_CAMPO[step])?.focus()}>
          <div className="grid gap-4">
          {step === 1 ? (
            <div className="grid gap-4">

              <KanbanContenidoFields form={form} update={update} invalid={Boolean(error) && step === 1} tipos={tipos} />
            </div>
          ) : (
            <KanbanSeguimientoFields form={form} update={update} miembros={miembros} invalid={Boolean(error) && step === 2} />
          )}

          <InlineError>{error}</InlineError>
          </div>
        </ModalViews>
        {/* Enter en un campo envía el formulario. */}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
      <ModalFooter onCancel={step === 1 ? onClose : () => goTo(1)} cancelLabel={step === 1 ? "Cancelar" : "Atrás"}
        onConfirm={step === 1 ? handleContinue : () => void handleSave()} saving={saving}
        confirmLabel={step === 1 ? "Continuar" : "Crear tarjeta"} />
    </>
  )

  if (enFicha) {
    return (
      <FichaLateral open={open} titulo={title} onClose={onClose}
        aside={<span className="shrink-0 text-body-sm text-muted-foreground" aria-live="polite">Paso {step} de 2</span>}>
        {contenido}
      </FichaLateral>
    )
  }

  return (
    <ResponsiveShell open onClose={onClose} size="sm" title={title}>
      <ModalHeader title={title} step={{ current: step, total: 2 }} onClose={onClose} />
      {contenido}
    </ResponsiveShell>
  )
}
