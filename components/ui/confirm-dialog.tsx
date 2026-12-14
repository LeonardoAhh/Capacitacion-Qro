"use client"

import * as React from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell, type ModalSize } from "@/components/ui/responsive-shell"

export type ConfirmTone = "default" | "destructive" | "warning" | "info" | "success"

/**
 * Un solo diseño de confirmación en todo el sistema, igual a la vista de borrar dentro de una ficha
 * (RecordDialog): encabezado con título y X, un párrafo y el pie con 2 botones. Sin íconos.
 * Al borrar: título en pregunta ("¿Eliminar candidato?"), el nombre entre «» en la descripción,
 * que termina en "No se puede deshacer.", y confirmLabel "Eliminar" con tone "destructive".
 * "Quitar" cuando sale de una lista pero sigue existiendo; "Descartar", solo cambios sin guardar.
 */
export interface ConfirmOptions {
  title: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  size?: ModalSize
  tone?: ConfirmTone
  requireInputText?: string
}

interface ConfirmState extends ConfirmOptions {
  open: boolean
  resolve?: (value: boolean) => void
}

type Listener = (state: ConfirmState) => void
const listeners = new Set<Listener>()
let currentState: ConfirmState = { open: false, title: "" }

function setState(next: ConfirmState) {
  currentState = next
  listeners.forEach(listener => listener(next))
}

export function confirm(options: ConfirmOptions): Promise<boolean> {
  return new Promise(resolve => setState({ ...options, open: true, resolve }))
}

interface ConfirmationDialogProps extends ConfirmOptions {
  open: boolean
  inputValue: string
  onInputChange: (value: string) => void
  onCancel: () => void
  onConfirm: () => void
}

export function ConfirmationDialog({
  open, title, description, confirmLabel = "Confirmar", cancelLabel = "Cancelar",
  size = "xs", tone = "default", requireInputText, inputValue,
  onInputChange, onCancel, onConfirm,
}: ConfirmationDialogProps) {
  const inputRef = React.useRef<HTMLInputElement>(null)
  const normalizedInput = inputValue.trim().toLocaleUpperCase("es-MX")
  const normalizedTarget = requireInputText?.trim().toLocaleUpperCase("es-MX") ?? ""
  const confirmDisabled = Boolean(requireInputText && normalizedInput !== normalizedTarget)
  const confirmVariant = tone === "destructive" ? "destructive" : tone === "warning" ? "warning" : "primary"
  const isUppercaseTarget = Boolean(requireInputText && requireInputText === normalizedTarget)

  React.useEffect(() => {
    if (!open || !requireInputText) return
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus())
    return () => window.cancelAnimationFrame(frame)
  }, [open, requireInputText])

  return (
    <ResponsiveShell
      open={open}
      onClose={onCancel}
      title={title}
      description={description}
      size={size}
    >
      <ModalHeader title={title} onClose={onCancel} />
      <ModalBody className="space-y-4">
        {description && <p className="text-body-md text-muted-foreground">{description}</p>}
        {requireInputText && (
          // Etiqueta con su alto de línea: el contorno de foco del campo no la toca.
          <div className="grid gap-2">
            <Label htmlFor="confirm-required-text" className="text-body-sm leading-(--text-body-sm--line-height) font-normal text-muted-foreground">
              Escribe <span className="rounded-md bg-muted px-1 font-medium text-foreground select-all">{requireInputText}</span> para confirmar
            </Label>
            <Input
              ref={inputRef}
              id="confirm-required-text"
              value={inputValue}
              maxLength={requireInputText.length}
              onChange={event => onInputChange(isUppercaseTarget ? event.target.value.toLocaleUpperCase("es-MX") : event.target.value)}
              onKeyDown={event => {
                if (event.key === "Enter" && !confirmDisabled) {
                  event.preventDefault()
                  onConfirm()
                }
              }}
              autoComplete="off"
              autoCapitalize={isUppercaseTarget ? "characters" : "off"}
              spellCheck={false}
            />
          </div>
        )}
      </ModalBody>
      <ModalFooter
        onCancel={onCancel}
        cancelLabel={cancelLabel}
        onConfirm={onConfirm}
        confirmLabel={confirmLabel}
        confirmDisabled={confirmDisabled}
        confirmVariant={confirmVariant}
      />
    </ResponsiveShell>
  )
}

export function ConfirmProvider() {
  const [state, setLocalState] = React.useState<ConfirmState>(currentState)
  const [inputValue, setInputValue] = React.useState("")

  React.useEffect(() => {
    const listener: Listener = next => {
      setLocalState(next)
      setInputValue("")
    }
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }, [])

  const close = React.useCallback((value: boolean) => {
    state.resolve?.(value)
    setState({ ...currentState, open: false, resolve: undefined })
  }, [state])

  return (
    <ConfirmationDialog
      {...state}
      inputValue={inputValue}
      onInputChange={setInputValue}
      onCancel={() => close(false)}
      onConfirm={() => close(true)}
    />
  )
}
