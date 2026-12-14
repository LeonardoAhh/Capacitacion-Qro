"use client"

import { useId, useState } from "react"
import { Trash2 } from "lucide-react"
import { ChoiceToggle } from "@/components/ui/choice-toggle"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { ModalViews } from "@/components/ui/modal-views"
import { SaveStatus } from "@/components/ui/save-status"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import { useAutosave } from "@/lib/hooks/useAutosave"
import { notify } from "@/lib/notify"
import { borrarPuestoTabulador, guardarPuestoTabulador } from "@/lib/reclutamiento/tabulador-datos"
import { leerMonto, TIPOS_TABULADOR, type PuestoTabulador, type TipoTabulador } from "@/lib/reclutamiento/tabulador"
import { nombrePropio } from "@/lib/texto/nombre-propio"

type Borrador = { tipo: TipoTabulador; area: string; puesto: string; diario: string; mensual: string }

/**
 * Agregar o editar un puesto del tabulador (solo dev). Diario y mensual se capturan los dos, tal
 * como los da RH: el mensual no siempre es diario × 365/12. Como las fichas: al editar cada cambio
 * se guarda solo, y Quitar pide confirmar en una vista del mismo modal.
 */
export function TabuladorPuestoDialog({ puesto, anio, tipo, areas, onClose, onGuardado }: {
  /** null = cerrado; "nuevo" = alta en `anio` y `tipo`; o el puesto que se edita. */
  puesto: PuestoTabulador | "nuevo" | null
  anio: number
  tipo: TipoTabulador
  /** Áreas ya capturadas, para sugerirlas al escribir. */
  areas: readonly string[]
  onClose: () => void
  onGuardado: () => Promise<void>
}) {
  const id = useId()
  const nuevo = puesto === "nuevo"
  const existente = puesto && puesto !== "nuevo" ? puesto : null
  const [borrador, setBorrador] = useState<Borrador>({ tipo, area: "", puesto: "", diario: "", mensual: "" })
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [vista, setVista] = useState<"form" | "quitar">("form")

  const autosave = useAutosave<Borrador>(async valor => {
    if (!existente) return false
    const fallo = await guardar(existente.id, existente.anio, valor)
    setError(fallo)
    if (!fallo) await onGuardado()
    return !fallo
  })

  useAlCambiar(puesto, actual => {
    if (!actual) return
    setBorrador(actual === "nuevo"
      ? { tipo, area: "", puesto: "", diario: "", mensual: "" }
      : { tipo: actual.tipo, area: actual.area, puesto: actual.puesto, diario: String(actual.sueldo_diario), mensual: String(actual.sueldo_mensual) })
    setError(null)
    setVista("form")
    autosave.reset()
  })

  /** Guarda el borrador si está completo; devuelve el problema o null. */
  async function guardar(idPuesto: string | null, anioPuesto: number, valor: Borrador): Promise<string | null> {
    const problema = problemaDe(valor)
    if (problema) return problema
    return guardarPuestoTabulador(idPuesto, {
      anio: anioPuesto, tipo: valor.tipo, area: valor.area, puesto: valor.puesto,
      sueldo_diario: leerMonto(valor.diario)!, sueldo_mensual: leerMonto(valor.mensual)!,
    })
  }

  const cambiar = (cambios: Partial<Borrador>) => {
    const siguiente = { ...borrador, ...cambios }
    setBorrador(siguiente)
    if (!existente) { setError(null); return }
    const problema = problemaDe(siguiente)
    setError(problema)
    if (problema) autosave.reset()
    else autosave.schedule(siguiente)
  }

  async function agregar() {
    setGuardando(true)
    const fallo = await guardar(null, anio, borrador)
    setGuardando(false)
    if (fallo) { setError(fallo); return }
    notify.success("Puesto agregado")
    await onGuardado()
    onClose()
  }

  async function quitar() {
    if (!existente) return
    setGuardando(true)
    const fallo = await borrarPuestoTabulador(existente.id)
    setGuardando(false)
    if (fallo) { setError(fallo); setVista("form"); return }
    notify.success("Puesto quitado")
    await onGuardado()
    onClose()
  }

  const cerrar = () => {
    void autosave.flush()
    onClose()
  }

  // Edición: el título es el registro, como en las fichas.
  const titulo = vista === "quitar" ? "¿Quitar puesto?" : existente ? nombrePropio(existente.puesto) : `Agregar puesto · ${anio}`

  return (
    <ResponsiveShell open={puesto !== null} onClose={cerrar} size="sm" title={titulo}>
      <ModalHeader title={titulo} onClose={cerrar}
        aside={existente && vista === "form" ? <SaveStatus status={error ? "error" : autosave.status} error={error ?? undefined} /> : undefined} />
      <ModalViews view={vista} direction={vista === "quitar" ? 1 : -1} focusOnEnter={vista === "quitar"}>
        {vista === "quitar" && existente ? (
          <p className="text-body-md text-muted-foreground">
            «{nombrePropio(existente.puesto)}» sale del tabulador {existente.anio} de {nombrePropio(existente.area)}. No se puede deshacer.
          </p>
        ) : (
          <div className="space-y-4">
            <ChoiceToggle id={`${id}-tipo`} label="Tipo" value={borrador.tipo} options={TIPOS_TABULADOR} onChange={valor => cambiar({ tipo: valor })} />
            <div className="space-y-2">
              <Label htmlFor={`${id}-area`}>Área</Label>
              <Input id={`${id}-area`} list={`${id}-areas`} autoComplete="off" maxLength={80} value={borrador.area}
                onChange={event => cambiar({ area: event.target.value })} />
              <datalist id={`${id}-areas`}>{areas.map(a => <option key={a} value={a} />)}</datalist>
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${id}-puesto`}>Puesto</Label>
              <Input id={`${id}-puesto`} autoComplete="off" maxLength={120} value={borrador.puesto}
                onChange={event => cambiar({ puesto: event.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor={`${id}-diario`}>Sueldo diario</Label>
                <Input id={`${id}-diario`} inputMode="decimal" autoComplete="off" placeholder="0.00"
                  value={borrador.diario} onChange={event => cambiar({ diario: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${id}-mensual`}>Sueldo mensual</Label>
                <Input id={`${id}-mensual`} inputMode="decimal" autoComplete="off" placeholder="0.00"
                  value={borrador.mensual} onChange={event => cambiar({ mensual: event.target.value })} />
              </div>
            </div>
            {nuevo && error && <p role="alert" className="text-body-sm text-destructive">{error}</p>}
          </div>
        )}
      </ModalViews>
      {vista === "quitar" ? (
        <ModalFooter onCancel={() => setVista("form")} cancelLabel="Atrás" onConfirm={() => void quitar()}
          confirmLabel="Quitar" confirmVariant="destructive" saving={guardando} />
      ) : existente ? (
        <ModalFooter secondaryAction={{ label: "Quitar", icon: <Trash2 aria-hidden="true" />, onClick: () => setVista("quitar"), variant: "ghost", destructive: true }} />
      ) : (
        <ModalFooter onCancel={onClose} onConfirm={() => void agregar()} confirmLabel="Agregar" saving={guardando} />
      )}
    </ResponsiveShell>
  )
}

/** Lo que falta para guardar el borrador, o null si está completo. */
function problemaDe(valor: Borrador): string | null {
  return !valor.area.trim() ? "Escribe el área"
    : !valor.puesto.trim() ? "Escribe el puesto"
      : leerMonto(valor.diario) === null ? "Escribe el sueldo diario (solo números, hasta 2 decimales)"
        : leerMonto(valor.mensual) === null ? "Escribe el sueldo mensual (solo números, hasta 2 decimales)"
          : null
}
