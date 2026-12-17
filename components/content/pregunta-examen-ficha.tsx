"use client"

import { useState } from "react"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { InlineError } from "@/components/ui/alert"
import { ChoiceToggle } from "@/components/ui/choice-toggle"
import { Field } from "@/components/ui/field"
import { MultiSelect } from "@/components/ui/multi-select"
import { ModalFooter } from "@/components/ui/responsive-shell"
import { ModalViews } from "@/components/ui/modal-views"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { FichaLateral } from "@/components/content/ficha-lateral"
import type { PreguntaInsert, PuestoExamen, TipoPregunta } from "@/lib/hooks/useExamenes"
import { describeSupabaseError } from "@/lib/supabase/errors"

type Paso = 1 | 2 | 3
const PASOS = 3
const OPCIONES = [
  { value: "a", field: "opcion_a", label: "Opción A" },
  { value: "b", field: "opcion_b", label: "Opción B" },
  { value: "c", field: "opcion_c", label: "Opción C" },
] as const
const TIPOS = [
  { value: "opcion", label: "Opción múltiple" },
  { value: "abierta", label: "Abierta" },
] as const satisfies readonly { value: TipoPregunta; label: string }[]
const LETRAS = OPCIONES.map(({ value }) => ({ value, label: value.toUpperCase() }))

const VACIA: PreguntaInsert = {
  departamento: "", puestos: [], pregunta: "", tipo: "opcion",
  opcion_a: "", opcion_b: "", opcion_c: "", respuesta_correcta: null, respuesta_esperada: "",
}

/** Lo que falta en el paso, o null si se puede seguir. */
function problemaDe(form: PreguntaInsert, paso: Paso): string | null {
  if (paso === 1) return form.departamento ? null : "Elige el departamento."
  if (paso === 2) return form.pregunta.trim() ? null : "Escribe la pregunta."
  if (form.tipo === "abierta") return form.respuesta_esperada?.trim() ? null : "Escribe la respuesta esperada."
  if (OPCIONES.some(({ field }) => !form[field]?.trim())) return "Escribe las tres opciones."
  return form.respuesta_correcta ? null : "Elige la respuesta correcta."
}

/** Campo que recibe el foco al entrar a cada paso. */
function primerCampo(paso: Paso, tipo: TipoPregunta) {
  if (paso === 1) return "pregunta-departamento"
  if (paso === 2) return `pregunta-tipo-${tipo}`
  return tipo === "abierta" ? "pregunta-esperada" : "pregunta-opcion_a"
}

/**
 * Pregunta del banco en la ficha junto a la tabla (FichaLateral): crear y editar son el mismo
 * asistente de 3 pasos (dónde aplica, la pregunta y su respuesta) y se guarda al final.
 */
export function PreguntaExamenFicha({ open, initial, departamentos, puestos, readOnly, onClose, onSave }: {
  open: boolean
  /** Pregunta a editar; null crea una nueva. */
  initial: PreguntaInsert | null
  departamentos: readonly string[]
  puestos: readonly PuestoExamen[]
  readOnly: boolean
  onClose: () => void
  onSave: (pregunta: PreguntaInsert) => Promise<void>
}) {
  const editando = initial !== null
  const [form, setForm] = useState<PreguntaInsert>(initial ?? VACIA)
  const [paso, setPaso] = useState<Paso>(1)
  // 1: avanza (entra desde la derecha); -1: regresa.
  const [direccion, setDireccion] = useState(1)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Los puestos son del departamento elegido; se guardan por id y se muestran por nombre.
  const delDepartamento = puestos.filter(p => p.departamento === form.departamento)
  const nombrePorId = new Map(delDepartamento.map(p => [p.id, p.nombre]))
  const idPorNombre = new Map(delDepartamento.map(p => [p.nombre, p.id]))

  const update = <K extends keyof PreguntaInsert>(campo: K, valor: PreguntaInsert[K]) => {
    setForm(actual => ({ ...actual, [campo]: valor }))
    setError(null)
  }

  const ir = (siguiente: Paso) => {
    setError(null)
    setDireccion(siguiente > paso ? 1 : -1)
    setPaso(siguiente)
  }

  const continuar = () => {
    const problema = problemaDe(form, paso)
    if (problema) return setError(problema)
    ir((paso + 1) as Paso)
  }

  const guardar = async () => {
    const problema = problemaDe(form, 3)
    if (problema) return setError(problema)
    setSaving(true)
    setError(null)
    try {
      await onSave({ ...form, pregunta: form.pregunta.trim() })
    } catch (cause) {
      setError(describeSupabaseError(cause, "No se pudo guardar la pregunta"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <FichaLateral open={open} titulo={editando ? initial.pregunta : "Nueva pregunta"} onClose={onClose}
      aside={<span className="shrink-0 text-body-sm text-muted-foreground" aria-live="polite">Paso {paso} de {PASOS}</span>}>
      {/* Cada paso entra deslizándose (ModalViews); al cambiar de paso, el foco va a su primer campo. */}
      <ModalViews view={`paso-${paso}`} direction={direccion} focusOnEnter={false}
        onEnter={() => document.getElementById(primerCampo(paso, form.tipo))?.focus()}>
        <div className="grid gap-4">
          {paso === 1 && <>
            <Field label="Departamento" id="pregunta-departamento">
              <Select value={form.departamento} onValueChange={valor => { update("departamento", valor); update("puestos", []) }}>
                <SelectTrigger id="pregunta-departamento"><SelectValue placeholder="Falta el departamento" /></SelectTrigger>
                <SelectContent>
                  {departamentos.map(dep => <SelectItem key={dep} value={dep}>{nombrePropio(dep)}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Puestos" id="pregunta-puestos" hint="Sin puestos, la pregunta sale para todo el departamento.">
              <MultiSelect id="pregunta-puestos" disabled={!form.departamento}
                options={delDepartamento.map(p => p.nombre)}
                value={form.puestos.flatMap(id => nombrePorId.get(id) ?? [])}
                onValueChange={nombres => update("puestos", nombres.flatMap(nombre => idPorNombre.get(nombre) ?? []))}
                placeholder="Todos los puestos del departamento" emptyLabel="Este departamento no tiene puestos" />
            </Field>
          </>}

          {paso === 2 && <>
            <ChoiceToggle id="pregunta-tipo" label="Tipo de pregunta" value={form.tipo} options={TIPOS}
              onChange={tipo => update("tipo", tipo)} />
            <Field label="Pregunta">
              <Textarea id="pregunta-texto" rows={3} placeholder="Escribe la pregunta…" value={form.pregunta}
                onChange={event => update("pregunta", event.target.value)} />
            </Field>
          </>}

          {paso === 3 && form.tipo === "abierta" && (
            <Field label="Respuesta esperada" hint="Guía para quien califica; no sale en el examen impreso.">
              <Textarea id="pregunta-esperada" rows={4} placeholder="Lo que debe contestar la persona…" value={form.respuesta_esperada ?? ""}
                onChange={event => update("respuesta_esperada", event.target.value)} />
            </Field>
          )}

          {paso === 3 && form.tipo === "opcion" && <>
            {OPCIONES.map(({ field, label }) => (
              <Field key={field} label={label}>
                <Textarea id={`pregunta-${field}`} rows={2} placeholder={`Texto de la ${label.toLowerCase()}`} value={form[field] ?? ""}
                  onChange={event => update(field, event.target.value)} />
              </Field>
            ))}
            <ChoiceToggle id="pregunta-respuesta" label="Respuesta correcta" value={form.respuesta_correcta} options={LETRAS}
              onChange={letra => update("respuesta_correcta", letra)} />
          </>}

          <InlineError>{error}</InlineError>
        </div>
      </ModalViews>
      <ModalFooter onCancel={paso === 1 ? onClose : () => ir((paso - 1) as Paso)}
        cancelLabel={paso === 1 ? "Cancelar" : "Atrás"}
        onConfirm={paso === PASOS ? guardar : continuar}
        confirmLabel={paso === PASOS ? (editando ? "Guardar cambios" : "Guardar pregunta") : "Continuar"}
        saving={saving} confirmDisabled={paso === PASOS && readOnly} />
    </FichaLateral>
  )
}
