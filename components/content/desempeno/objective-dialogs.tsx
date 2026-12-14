"use client"

import { useId, useState } from "react"
import { Trash2 } from "lucide-react"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ModalViews } from "@/components/ui/modal-views"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { SaveStatus } from "@/components/ui/save-status"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import {
  actualizarObjetivoPuesto,
  aplicarObjetivosAHermanos,
  crearObjetivoPuesto,
  eliminarObjetivoPuesto,
  prepararAnioMasivo,
  type ObjetivoPuesto,
  type PuestoObjetivoMeta,
} from "@/lib/desempeno/objetivos-base"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import { useAutosave } from "@/lib/hooks/useAutosave"
import { notify } from "@/lib/notify"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { nombrePropio } from "@/lib/texto/nombre-propio"

/**
 * Alta y edición de un objetivo SMART.
 * El alta guarda con Guardar objetivo; la edición guarda sola con SaveStatus y lleva Eliminar en el pie.
 */
export function ObjectiveFormDialog({
  open,
  onClose,
  positionId,
  puestoNombre,
  anio,
  objetivo,
}: {
  open: boolean
  onClose: () => void
  positionId: string
  puestoNombre: string
  anio: number
  objetivo: ObjetivoPuesto | null
}) {
  const descId = useId()
  const metaId = useId()
  const [vista, setVista] = useState<"form" | "eliminar">("form")
  const [descripcion, setDescripcion] = useState("")
  const [resultado, setResultado] = useState("100%")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [eliminando, setEliminando] = useState(false)

  const editando = Boolean(objetivo)

  const autosave = useAutosave<{ descripcion: string; resultado: string }>(async valor => {
    if (!objetivo) return false
    try {
      await actualizarObjetivoPuesto(objetivo.id, valor)
      return true
    } catch (cause) {
      notify.error(describeSupabaseError(cause, "No se pudo guardar el objetivo"))
      return false
    }
  })

  useAlCambiar(open, abierto => {
    if (!abierto) return
    setDescripcion(objetivo?.descripcion ?? "")
    setResultado(objetivo?.resultado ?? "100%")
    setError(null)
    setVista("form")
    autosave.reset()
  })

  const validar = (desc: string, meta: string) => {
    if (!desc.trim()) return "Falta la descripción del objetivo"
    if (!meta.trim()) return "Falta la meta esperada"
    return null
  }

  const programarGuardado = (nextDesc: string, nextMeta: string) => {
    if (!objetivo) return
    const problema = validar(nextDesc, nextMeta)
    setError(problema)
    if (problema) {
      autosave.reset()
      return
    }
    if (nextDesc.trim() === objetivo.descripcion.trim() && nextMeta.trim() === objetivo.resultado.trim()) {
      autosave.reset()
      return
    }
    autosave.schedule({ descripcion: nextDesc, resultado: nextMeta })
  }

  const crear = async () => {
    const problema = validar(descripcion, resultado)
    if (problema) {
      setError(problema)
      notify.error(problema)
      return
    }
    if (saving) return
    setError(null)
    setSaving(true)
    try {
      await crearObjetivoPuesto({ position_id: positionId, anio, descripcion, resultado })
      notify.success("Objetivo agregado")
      onClose()
    } catch (cause) {
      notify.error(describeSupabaseError(cause, "No se pudo agregar el objetivo"))
    } finally {
      setSaving(false)
    }
  }

  const confirmarEliminar = async () => {
    if (!objetivo || eliminando) return
    autosave.reset()
    setEliminando(true)
    try {
      await eliminarObjetivoPuesto(positionId, anio, objetivo.id)
      notify.success("Objetivo eliminado")
      onClose()
    } catch (cause) {
      notify.error(describeSupabaseError(cause, "No se pudo eliminar el objetivo"))
    } finally {
      setEliminando(false)
    }
  }

  const close = () => {
    void autosave.flush()
    onClose()
  }

  const titulo = vista === "eliminar"
    ? "¿Eliminar objetivo?"
    : objetivo
      ? `Editar objetivo ${objetivo.numero}`
      : "Nuevo objetivo"
  const subtitulo = objetivo ? undefined : `${nombrePropio(puestoNombre)} · ${anio}`
  const valid = !validar(descripcion, resultado)

  return (
    <ResponsiveShell
      open={open}
      onClose={close}
      title={titulo}
      description={subtitulo}
      size="md"
    >
      <ModalHeader
        title={titulo}
        subtitle={subtitulo}
        onClose={close}
        aside={editando && vista === "form" ? <SaveStatus status={error ? "error" : autosave.status} error={error ?? undefined} /> : undefined}
      />

      <ModalViews view={vista} direction={vista === "eliminar" ? 1 : -1} focusOnEnter={vista === "eliminar"}>
        {vista === "eliminar" ? (
          <p className="text-body-md text-muted-foreground">
            Se eliminará el objetivo {objetivo?.numero} de {nombrePropio(puestoNombre)} ({anio}) y se renumerará el resto. No se puede deshacer.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor={descId}>Descripción del objetivo SMART</Label>
              <Textarea
                id={descId}
                rows={4}
                value={descripcion}
                onChange={event => {
                  const next = event.target.value
                  setDescripcion(next)
                  if (editando) programarGuardado(next, resultado)
                }}
                onBlur={editando ? () => { void autosave.flush() } : undefined}
                placeholder="Ej. Cumplir al 100% con el programa de producción semanal sin desviaciones."
                disabled={saving}
                aria-invalid={Boolean(error?.includes("descripción")) || undefined}
                autoFocus={!editando}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={metaId}>Meta esperada</Label>
              <Input
                id={metaId}
                value={resultado}
                onChange={event => {
                  const next = event.target.value
                  setResultado(next)
                  if (editando) programarGuardado(descripcion, next)
                }}
                onBlur={editando ? () => { void autosave.flush() } : undefined}
                onKeyDown={event => {
                  if (event.key !== "Enter") return
                  if (editando) void autosave.flush()
                  else void crear()
                }}
                placeholder="Ej. 100%, <= 3%, 0"
                disabled={saving}
                aria-invalid={Boolean(error?.includes("meta")) || undefined}
              />
              <p className="text-body-sm text-muted-foreground">
                Aparece en la columna Objetivo al evaluar y al imprimir el formato.
              </p>
            </div>
          </div>
        )}
      </ModalViews>

      {vista === "eliminar" ? (
        <ModalFooter
          onCancel={() => setVista("form")}
          cancelLabel="Atrás"
          onConfirm={() => void confirmarEliminar()}
          confirmLabel="Eliminar"
          confirmVariant="destructive"
          saving={eliminando}
        />
      ) : editando ? (
        <ModalFooter
          secondaryAction={{
            label: "Eliminar",
            icon: <Trash2 aria-hidden="true" />,
            onClick: () => setVista("eliminar"),
            variant: "ghost",
            destructive: true,
          }}
        />
      ) : (
        <ModalFooter
          onCancel={close}
          onConfirm={() => void crear()}
          confirmLabel="Guardar objetivo"
          confirmDisabled={!valid}
          saving={saving}
        />
      )}
    </ResponsiveShell>
  )
}

/** Modal para preparar un nuevo año (ej. 2027) copiando desde un año existente o empezando vacío. */
export function PrepareYearDialog({
  open,
  onClose,
  aniosConDatos,
  conteoPorAnio,
  anioSugerido,
  onPrepared,
}: {
  open: boolean
  onClose: () => void
  aniosConDatos: number[]
  conteoPorAnio: Record<number, number>
  anioSugerido: number
  onPrepared: (anioDestino: number) => void
}) {
  const [anioDestino, setAnioDestino] = useState(String(anioSugerido))
  const [anioOrigen, setAnioOrigen] = useState<string>(() => {
    const ultimoConDatos = aniosConDatos[aniosConDatos.length - 1]
    return ultimoConDatos ? String(ultimoConDatos) : "vacio"
  })
  const [saving, setSaving] = useState(false)

  // Al abrir, sugiere el año destino y el último año con datos como origen.
  useAlCambiar(open, abierto => {
    if (!abierto) return
    setAnioDestino(String(anioSugerido))
    const ultimoConDatos = aniosConDatos[aniosConDatos.length - 1]
    setAnioOrigen(ultimoConDatos ? String(ultimoConDatos) : "vacio")
  })

  const destinoNum = Number(anioDestino)
  const destinoValido = Number.isInteger(destinoNum) && destinoNum >= 2020 && destinoNum <= 2100
  const origenNum = anioOrigen !== "vacio" ? Number(anioOrigen) : null
  const mismosAnios = origenNum !== null && origenNum === destinoNum

  const confirmPrepare = async () => {
    if (!destinoValido || mismosAnios || saving) return
    if (origenNum === null) {
      onPrepared(destinoNum)
      notify.success(`Año ${destinoNum} listo para capturar`)
      onClose()
      return
    }
    setSaving(true)
    try {
      const { puestosCopiados, objetivosCopiados } = await prepararAnioMasivo(origenNum, destinoNum)
      onPrepared(destinoNum)
      if (puestosCopiados === 0) {
        notify.info("Nada que copiar", { description: `Todos los puestos ya tenían objetivos en ${destinoNum}` })
      } else {
        notify.success(`Objetivos copiados a ${destinoNum}`, { description: `${objetivosCopiados} objetivos en ${puestosCopiados} puestos` })
      }
      onClose()
    } catch (cause) {
      notify.error(describeSupabaseError(cause, "No se pudo preparar el año"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <ResponsiveShell
      open={open}
      onClose={onClose}
      title="Preparar año de objetivos"
      description="Crea un nuevo periodo anual o copia los objetivos de un año anterior."
      size="sm"
    >
      <ModalHeader
        title="Preparar año de objetivos"
        subtitle="Crea un nuevo periodo anual o copia los objetivos de un año anterior."
        onClose={onClose}
      />
      <form
        onSubmit={event => {
          event.preventDefault()
          void confirmPrepare()
        }}
        className="flex min-h-0 flex-1 flex-col"
      >
        <ModalBody className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="objetivos-anio-destino">Año nuevo</Label>
            <Input
              id="objetivos-anio-destino"
              type="number"
              min={2020}
              max={2100}
              step={1}
              value={anioDestino}
              onChange={event => setAnioDestino(event.target.value)}
              disabled={saving}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="objetivos-anio-origen">Base inicial</Label>
            <Select value={anioOrigen} onValueChange={setAnioOrigen} disabled={saving}>
              <SelectTrigger id="objetivos-anio-origen">
                <SelectValue placeholder="Selecciona un año base" />
              </SelectTrigger>
              <SelectContent>
                {aniosConDatos.map(y => (
                  <SelectItem key={y} value={String(y)}>
                    Copiar de {y} ({conteoPorAnio[y] ?? 0} puestos)
                  </SelectItem>
                ))}
                <SelectItem value="vacio">Empezar sin copiar (heredar por puesto)</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-body-sm text-muted-foreground">
              Los puestos que ya tengan objetivos en {destinoValido ? destinoNum : "ese año"} no se sobrescriben.
            </p>
          </div>
          {mismosAnios && (
            <p role="alert" className="text-body-sm text-destructive">
              Elige un año destino distinto al año de origen.
            </p>
          )}
        </ModalBody>
        <ModalFooter
          onCancel={onClose}
          onConfirm={() => void confirmPrepare()}
          confirmLabel={origenNum !== null ? `Copiar a ${destinoValido ? destinoNum : ""}` : "Continuar"}
          confirmDisabled={!destinoValido || mismosAnios}
          saving={saving}
        />
      </form>
    </ResponsiveShell>
  )
}

/** Modal para replicar los objetivos de este puesto a sus niveles hermanos (A/B/C/D/E). */
export function ApplySiblingsDialog({
  open,
  onClose,
  puestoOrigen,
  hermanos,
  anio,
  cantidadObjetivos,
}: {
  open: boolean
  onClose: () => void
  puestoOrigen: PuestoObjetivoMeta
  hermanos: readonly PuestoObjetivoMeta[]
  anio: number
  cantidadObjetivos: number
}) {
  const [seleccionados, setSeleccionados] = useState<string[]>(() => hermanos.map(h => h.id))
  const [saving, setSaving] = useState(false)

  // Al abrir, todos los puestos hermanos empiezan marcados.
  useAlCambiar(open, abierto => {
    if (abierto) setSeleccionados(hermanos.map(h => h.id))
  })

  const toggle = (id: string) => {
    setSeleccionados(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]))
  }

  const handleApply = async () => {
    if (seleccionados.length === 0 || saving) return
    setSaving(true)
    try {
      const n = await aplicarObjetivosAHermanos(puestoOrigen.id, seleccionados, anio)
      notify.success(`Objetivos de ${anio} aplicados`, { description: `Se aplicaron a ${n} ${n === 1 ? "puesto" : "puestos"}` })
      onClose()
    } catch (cause) {
      notify.error(describeSupabaseError(cause, "No se pudieron aplicar los objetivos"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <ResponsiveShell
      open={open}
      onClose={onClose}
      title="Aplicar a otros niveles"
      description={`Reemplaza los objetivos de ${anio} en los niveles elegidos con los ${cantidadObjetivos} de ${nombrePropio(puestoOrigen.name)}.`}
      size="sm"
    >
      <ModalHeader
        title="Aplicar a otros niveles"
        subtitle={`Copia los ${cantidadObjetivos} objetivos de ${anio} desde ${nombrePropio(puestoOrigen.name)}.`}
        onClose={onClose}
      />
      <ModalBody className="space-y-3">
        <p className="text-body-sm text-muted-foreground">
          Se reemplazarán los objetivos de {anio} únicamente en los puestos marcados:
        </p>
        <ul className="divide-y divide-border rounded-md border border-border">
          {hermanos.map(hermano => {
            const checked = seleccionados.includes(hermano.id)
            const checkId = `sibling-${hermano.id}`
            return (
              <li key={hermano.id}>
                <label
                  htmlFor={checkId}
                  className="flex min-h-(--menu-item-height) cursor-pointer items-center gap-3 px-3 py-2 text-body-md text-foreground hover:bg-row-hover"
                >
                  <Checkbox
                    id={checkId}
                    checked={checked}
                    onCheckedChange={() => toggle(hermano.id)}
                    disabled={saving}
                  />
                  <span className="min-w-0 flex-1 truncate">{nombrePropio(hermano.name)}</span>
                </label>
              </li>
            )
          })}
        </ul>
      </ModalBody>
      <ModalFooter
        onCancel={onClose}
        onConfirm={() => void handleApply()}
        confirmLabel={`Aplicar (${seleccionados.length})`}
        confirmDisabled={seleccionados.length === 0}
        saving={saving}
      />
    </ResponsiveShell>
  )
}
