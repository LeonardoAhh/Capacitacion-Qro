"use client"

import { useId, useState } from "react"
import { Trash2 } from "lucide-react"
import { ChoiceToggle } from "@/components/ui/choice-toggle"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import { notify } from "@/lib/notify"
import { borrarPuestoTabulador, guardarPuestoTabulador } from "@/lib/reclutamiento/tabulador-datos"
import { leerMonto, TIPOS_TABULADOR, type PuestoTabulador, type TipoTabulador } from "@/lib/reclutamiento/tabulador"
import { nombrePropio } from "@/lib/texto/nombre-propio"

type Borrador = { tipo: TipoTabulador; area: string; puesto: string; diario: string; mensual: string }

/**
 * Agregar o editar un puesto del tabulador (solo dev). Diario y mensual se capturan los dos, tal
 * como los da RH: el mensual no siempre es diario × 365/12. Al editar, Eliminar lo quita.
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
  const [borrador, setBorrador] = useState<Borrador>({ tipo, area: "", puesto: "", diario: "", mensual: "" })
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  useAlCambiar(puesto, actual => {
    if (!actual) return
    setBorrador(actual === "nuevo"
      ? { tipo, area: "", puesto: "", diario: "", mensual: "" }
      : { tipo: actual.tipo, area: actual.area, puesto: actual.puesto, diario: String(actual.sueldo_diario), mensual: String(actual.sueldo_mensual) })
    setError(null)
  })

  const cambiar = (cambios: Partial<Borrador>) => {
    setBorrador(previo => ({ ...previo, ...cambios }))
    setError(null)
  }

  async function guardar() {
    const diario = leerMonto(borrador.diario)
    const mensual = leerMonto(borrador.mensual)
    const problema = !borrador.area.trim() ? "Escribe el área"
      : !borrador.puesto.trim() ? "Escribe el puesto"
        : diario === null ? "Escribe el sueldo diario (solo números, hasta 2 decimales)"
          : mensual === null ? "Escribe el sueldo mensual (solo números, hasta 2 decimales)"
            : null
    if (problema || diario === null || mensual === null) { setError(problema); return }
    setGuardando(true)
    const fallo = await guardarPuestoTabulador(nuevo || !puesto ? null : puesto.id, {
      anio: nuevo || !puesto ? anio : puesto.anio, tipo: borrador.tipo, area: borrador.area, puesto: borrador.puesto,
      sueldo_diario: diario, sueldo_mensual: mensual,
    })
    setGuardando(false)
    if (fallo) { setError(fallo); return }
    notify.success(nuevo ? "Puesto agregado" : "Puesto actualizado")
    await onGuardado()
    onClose()
  }

  async function eliminar() {
    if (!puesto || puesto === "nuevo") return
    const ok = await notify.confirm({
      title: `Quitar ${nombrePropio(puesto.puesto)}`,
      description: `Sale del tabulador ${puesto.anio} de ${nombrePropio(puesto.area)}.`,
      confirmLabel: "Quitar",
      size: "xs",
      tone: "destructive",
    })
    if (!ok) return
    const fallo = await borrarPuestoTabulador(puesto.id)
    if (fallo) { setError(fallo); return }
    notify.success("Puesto quitado")
    await onGuardado()
    onClose()
  }

  const titulo = puesto && puesto !== "nuevo" ? `Editar puesto · ${puesto.anio}` : `Agregar puesto · ${anio}`

  return (
    <ResponsiveShell open={puesto !== null} onClose={onClose} size="sm" title={titulo}>
      <ModalHeader title={titulo} onClose={onClose} />
      <ModalBody className="space-y-4">
        <ChoiceToggle id={`${id}-tipo`} label="Tipo" value={borrador.tipo} options={TIPOS_TABULADOR} onChange={tipo => cambiar({ tipo })} />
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
            <Input id={`${id}-diario`} inputMode="decimal" autoComplete="off" className="tabular-nums" placeholder="0.00"
              value={borrador.diario} onChange={event => cambiar({ diario: event.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${id}-mensual`}>Sueldo mensual</Label>
            <Input id={`${id}-mensual`} inputMode="decimal" autoComplete="off" className="tabular-nums" placeholder="0.00"
              value={borrador.mensual} onChange={event => cambiar({ mensual: event.target.value })} />
          </div>
        </div>
        {error && <p role="alert" className="text-body-sm text-destructive">{error}</p>}
      </ModalBody>
      <ModalFooter onCancel={onClose} onConfirm={() => void guardar()} confirmLabel={nuevo ? "Agregar" : "Guardar"} saving={guardando}
        secondaryAction={nuevo ? undefined : { label: "Eliminar", icon: <Trash2 aria-hidden="true" />, onClick: () => void eliminar(), destructive: true, variant: "ghost" }} />
    </ResponsiveShell>
  )
}
