"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useMemo, useState } from "react"
import { BadgeAlert, Save, Trash2 } from "lucide-react"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { ModalViews } from "@/components/ui/modal-views"
import { SaveStatus } from "@/components/ui/save-status"
import { useAutosave } from "@/lib/hooks/useAutosave"
import type { ReglaPromocionInput, ReglaPromocionRow } from "@/lib/hooks/useReglasPromocionCRUD"
import { PROMOTION_ICON } from "@/lib/promociones/icon-styles"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { Alert, AlertDescription } from "@/components/ui/alert"

export interface PromReglaDialogProps {
  open: boolean
  regla: ReglaPromocionRow | null
  existingPuestos: string[]
  isReadOnly: boolean
  onClose: () => void
  onGuardar: (input: ReglaPromocionInput) => Promise<void>
  /** Edición: Eliminar en el pie y su confirmación dentro del mismo modal. */
  onEliminar: (id: string) => Promise<void>
}

type Borrador = {
  puesto: string; promocionA: string; meses: string; minExamen: string; minEval: string
  minCursos: string; descripcion: string; activo: boolean
}

/**
 * Alta y edición de una regla de promoción. El alta guarda con Agregar; la edición es una ficha:
 * cada cambio se guarda solo y Eliminar pide confirmar en una vista del mismo modal.
 */
export function PromReglaDialog({
  open,
  regla,
  existingPuestos,
  isReadOnly,
  onClose,
  onGuardar,
  onEliminar,
}: PromReglaDialogProps) {
  const isEdit = !!regla
  const [b, setB] = useState<Borrador>({
    puesto: regla?.puesto ?? "",
    promocionA: regla?.promocion_a ?? "",
    meses: String(regla?.min_temporalidad_meses ?? 12),
    minExamen: String(regla?.min_calificacion_examen ?? 80),
    minEval: String(regla?.min_calificacion_evaluacion ?? 70),
    minCursos: String(regla?.min_porcentaje_cursos ?? 80),
    descripcion: regla?.descripcion ?? "",
    activo: regla?.activo ?? true,
  })
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [vista, setVista] = useState<"form" | "eliminar">("form")

  const puestoDuplicado = useMemo(() => {
    const p = b.puesto.trim().toUpperCase()
    if (!p) return false
    if (isEdit && regla?.puesto.trim().toUpperCase() === p) return false
    return existingPuestos.some((x) => x.trim().toUpperCase() === p)
  }, [b.puesto, existingPuestos, isEdit, regla])

  /** La regla lista para guardar, o el problema que lo impide. */
  function armar(valor: Borrador): { input: ReglaPromocionInput } | { problema: string } {
    if (!valor.puesto.trim()) return { problema: "Ingresa el puesto actual" }
    if (puestoDuplicado) return { problema: "Ya existe una regla para ese puesto" }
    const mesesN = parseInt(valor.meses, 10)
    const minExamenN = parseFloat(valor.minExamen)
    const minEvalN = parseFloat(valor.minEval)
    const minCursosN = parseFloat(valor.minCursos)
    if (isNaN(mesesN) || mesesN < 0) return { problema: "Temporalidad inválida" }
    if (isNaN(minExamenN) || minExamenN < 0 || minExamenN > 100) return { problema: "Cal. examen debe estar entre 0 y 100" }
    if (isNaN(minEvalN) || minEvalN < 0 || minEvalN > 100) return { problema: "Cal. evaluación debe estar entre 0 y 100" }
    if (isNaN(minCursosN) || minCursosN < 0 || minCursosN > 100) return { problema: "% cursos debe estar entre 0 y 100" }
    return { input: {
      id: regla?.id,
      puesto: valor.puesto.trim(),
      promocion_a: valor.promocionA.trim() || null,
      min_temporalidad_meses: mesesN,
      min_calificacion_examen: minExamenN,
      min_calificacion_evaluacion: minEvalN,
      min_porcentaje_cursos: minCursosN,
      descripcion: valor.descripcion.trim() || null,
      activo: valor.activo,
    } }
  }

  const autosave = useAutosave<ReglaPromocionInput>(input => onGuardar(input).then(() => true, () => false))

  const cambiar = (cambios: Partial<Borrador>) => {
    const siguiente = { ...b, ...cambios }
    setB(siguiente)
    if (!isEdit || isReadOnly) { setError(null); return }
    const resultado = armar(siguiente)
    if ("problema" in resultado) { setError(resultado.problema); autosave.reset(); return }
    setError(null)
    autosave.schedule(resultado.input)
  }

  async function agregar() {
    const resultado = armar(b)
    if ("problema" in resultado) { setError(resultado.problema); return }
    setGuardando(true)
    setError(null)
    try {
      await onGuardar(resultado.input)
      onClose()
    } catch (err: unknown) {
      setError(describeSupabaseError(err, "No se pudo guardar"))
    } finally {
      setGuardando(false)
    }
  }

  async function eliminar() {
    if (!regla) return
    setGuardando(true)
    // El hook ya avisa si falla; el modal se queda en la confirmación.
    const ok = await onEliminar(regla.id).then(() => true, () => false)
    setGuardando(false)
    if (ok) onClose()
  }

  const cerrar = () => {
    void autosave.flush()
    onClose()
  }

  // Edición: el título es el registro, como en las fichas.
  const titulo = vista === "eliminar" ? "¿Eliminar regla?" : isEdit ? nombrePropio(regla?.puesto) : "Nueva regla"

  return (
    <ResponsiveShell open={open} onClose={cerrar} size="sm" title={titulo} description="Regla de promoción">
      <ModalHeader title={titulo} subtitle="Regla de promoción" onClose={cerrar}
        aside={isEdit && !isReadOnly && vista === "form" ? <SaveStatus status={error ? "error" : autosave.status} error={error ?? undefined} /> : undefined} />

      <ModalViews view={vista} direction={vista === "eliminar" ? 1 : -1} focusOnEnter={vista === "eliminar"}>
        {vista === "eliminar" ? (
          <p className="text-body-md text-muted-foreground">
            Se eliminará la regla de «{nombrePropio(regla?.puesto)}». No se puede deshacer.
          </p>
        ) : (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label className="text-body-sm text-muted-foreground">Puesto actual</Label>
            <Input
              type="text"
              placeholder="Ej. OPERADOR D"
              value={b.puesto}
              onChange={(e) => cambiar({ puesto: e.target.value })}
              disabled={isEdit || isReadOnly}
              className="bg-muted"
            />
            {puestoDuplicado && (
              <p className="text-body-sm text-destructive">Ya existe una regla para ese puesto</p>
            )}
          </div>
          <div className="space-y-2">
            <Label className="text-body-sm text-muted-foreground">Promoción a (opcional)</Label>
            <Input
              type="text"
              placeholder="Ej. OPERADOR C"
              value={b.promocionA}
              onChange={(e) => cambiar({ promocionA: e.target.value })}
              disabled={isReadOnly}
              className="bg-muted"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {([
            ["meses", "Temporalidad (meses)", 1, undefined],
            ["minExamen", "Cal. examen mín.", 0.01, 100],
            ["minEval", "Cal. evaluación mín.", 0.01, 100],
            ["minCursos", "% cursos mín.", 0.01, 100],
          ] as const).map(([campo, etiqueta, step, max]) => (
            <div key={campo} className="space-y-2">
              <Label className="text-body-sm text-muted-foreground">{etiqueta}</Label>
              <Input
                type="number"
                min={0}
                max={max}
                step={step}
                value={b[campo]}
                onChange={(e) => cambiar({ [campo]: e.target.value })}
                disabled={isReadOnly}
                className="bg-muted"
              />
            </div>
          ))}
        </div>

        <div className="space-y-2">
          <Label className="text-body-sm text-muted-foreground">Descripción (opcional)</Label>
          <Input
            type="text"
            placeholder="Notas internas sobre la regla"
            value={b.descripcion}
            onChange={(e) => cambiar({ descripcion: e.target.value })}
            disabled={isReadOnly}
            className="bg-muted"
          />
        </div>

        <div className="flex items-center justify-between rounded-xl border border-border/60 bg-muted/40 px-3 py-2.5">
          <div className="space-y-0.5">
            <Label className="text-body-md font-medium">Regla activa</Label>
            <p className="text-body-sm text-muted-foreground">
              Las reglas inactivas no se evalúan al calcular aptitud.
            </p>
          </div>
          <Switch checked={b.activo} onCheckedChange={activo => cambiar({ activo })} disabled={isReadOnly} />
        </div>

        {!isEdit && error && <Alert variant="destructive"><BadgeAlert aria-hidden="true" className="size-4" /><AlertDescription>{error}</AlertDescription></Alert>}
      </div>
        )}
      </ModalViews>

      {vista === "eliminar" ? (
        <ModalFooter onCancel={() => setVista("form")} cancelLabel="Atrás" onConfirm={() => void eliminar()}
          confirmLabel="Eliminar" confirmVariant="destructive" saving={guardando} />
      ) : isEdit ? (
        !isReadOnly && <ModalFooter secondaryAction={{ label: "Eliminar", icon: <Trash2 aria-hidden="true" />, onClick: () => setVista("eliminar"), variant: "ghost", destructive: true }} />
      ) : (
        <ModalFooter
          onCancel={onClose}
          onConfirm={() => void agregar()}
          saving={guardando}
          confirmLabel="Agregar"
          confirmIcon={<Save aria-hidden="true" className={PROMOTION_ICON.control} />}
          confirmDisabled={isReadOnly}
        />
      )}
    </ResponsiveShell>
  )
}
