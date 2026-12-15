"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useId, useRef, useState } from "react"
import { DateTextInput } from "@/components/ui/date-text-input"
import { Input } from "@/components/ui/input"
import { InlineError } from "@/components/ui/alert"
import { Field } from "@/components/ui/field"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { normalizeBirthdayDate } from "@/lib/cumpleanos"
import { notify } from "@/lib/notify"
import { EmployeeNumberInput } from "@/components/ui/employee-inputs"
import { describeSupabaseError } from "@/lib/supabase/errors"


interface CumpleanosRegistroDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
  initialNumero?: string | null
  initialEmail?: string | null
}

/**
 * Captura de fecha de nacimiento y correo de un colaborador existente, por su número.
 * Usa la misma ruta de importación con un solo registro: valida y guarda en el servidor.
 */
export function CumpleanosRegistroDialog({
  open,
  onOpenChange,
  onSaved,
  initialNumero,
  initialEmail,
}: CumpleanosRegistroDialogProps) {
  const formId = useId()
  const errorId = `${formId}-error`
  const numeroRef = useRef<HTMLInputElement>(null)
  const [numero, setNumero] = useState(initialNumero ?? "")
  const [fecha, setFecha] = useState("")
  const [email, setEmail] = useState(initialEmail ?? "")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  // Cambia al limpiar para que la fecha (con su propio texto) empiece vacía.
  const [version, setVersion] = useState(0)
  const [prevSeed, setPrevSeed] = useState(`${open}::${initialNumero ?? ""}::${initialEmail ?? ""}`)

  const currentSeed = `${open}::${initialNumero ?? ""}::${initialEmail ?? ""}`
  if (prevSeed !== currentSeed) {
    setPrevSeed(currentSeed)
    if (open) {
      setNumero(initialNumero ?? "")
      setFecha("")
      setEmail(initialEmail ?? "")
      setError(null)
      setVersion(v => v + 1)
    }
  }

  function resetFields() {
    setNumero("")
    setFecha("")
    setEmail("")
    setError(null)
    setVersion(v => v + 1)
  }

  function close() {
    resetFields()
    onOpenChange(false)
  }

  // Mientras guarda no se cierra (Escape, clic fuera ni Cancelar).
  function change(next: boolean) {
    if (saving) return
    if (next) onOpenChange(true)
    else close()
  }

  async function save() {
    const date = normalizeBirthdayDate(fecha)
    if (!fecha || "error" in date) {
      setError("La fecha de nacimiento no es válida")
      return
    }
    setError(null)
    setSaving(true)
    try {
      const response = await fetch("/api/cumpleanos/importar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", registros: [{ numero: numero.trim(), fecha_nacimiento: date.iso, email: email.trim() }] }),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error ?? "No se pudo guardar")
      if (payload.noEncontrados?.length) {
        setError(`No encontramos al número ${numero.trim()}.`)
        return
      }
      const result = payload.resultados?.[0] as { nombre: string; ok: boolean; error?: string } | undefined
      if (!result?.ok) throw new Error(result?.error ?? "No se pudo guardar")
      notify.success(`Cumpleaños de ${nombrePropio(result.nombre).split(" ")[0]} guardado`)
      onSaved()
      resetFields()
      window.requestAnimationFrame(() => numeroRef.current?.focus())
    } catch (saveError) {
      notify.error(describeSupabaseError(saveError, "No se pudo guardar"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <ResponsiveShell open={open} onClose={() => change(false)} size="sm" title="Nuevo cumpleaños">
      <ModalHeader title="Nuevo cumpleaños" onClose={() => change(false)} />
      <ModalBody>
        <form key={version} id={formId} className="grid gap-4 sm:grid-cols-2"
          onSubmit={event => { event.preventDefault(); void save() }}>
          <Field label="Número de empleado">
            <EmployeeNumberInput ref={numeroRef} id={`${formId}-numero`} required
              value={numero} onValueChange={setNumero} disabled={saving}
              aria-invalid={Boolean(error) || undefined} aria-describedby={error ? errorId : undefined} />
          </Field>
          <Field label="Fecha de nacimiento">
            <DateTextInput id={`${formId}-fecha`} required value={fecha} onValueChange={setFecha} disabled={saving}
              aria-invalid={Boolean(error) || undefined} aria-describedby={error ? errorId : undefined} />
          </Field>
          <Field label="Correo" className="sm:col-span-2">
            <Input id={`${formId}-email`} type="email" required maxLength={254} autoComplete="off"
              value={email} onChange={event => setEmail(event.target.value)} disabled={saving} />
          </Field>
          <InlineError id={errorId} className="sm:col-span-2">{error}</InlineError>
          {/* Enter en un campo envía el formulario. */}
          <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
        </form>
      </ModalBody>
      <ModalFooter onCancel={() => change(false)} cancelLabel="Cerrar" onConfirm={() => void save()} saving={saving} />
    </ResponsiveShell>
  )
}
