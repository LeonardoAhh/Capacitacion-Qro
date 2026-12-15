"use client"

import * as React from "react"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

type ControlProps = { id?: string; "aria-invalid"?: React.AriaAttributes["aria-invalid"]; "aria-describedby"?: string }

/**
 * Campo de formulario: etiqueta, control, ayuda y error, siempre con 8px entre etiqueta y control.
 * `children` es el control (Input, Textarea, DateTextInput…): Field le pone su `id` (o usa el que ya
 * trae), `aria-invalid` si hay error y `aria-describedby` hacia la ayuda y el error. Si el control
 * real va adentro (Select, un picker), pasa `id` con el suyo: la etiqueta apunta a él.
 */
export function Field({ label, id, required, hint, error, aside, className, labelClassName, children }: {
  label: React.ReactNode
  /** Id del control; si no se da, se usa el del hijo o uno generado. */
  id?: string
  /** Marca de obligatorio: asterisco rojo y "(obligatorio)" para lectores de pantalla. */
  required?: boolean
  /** Ayuda corta en gris bajo el control. */
  hint?: React.ReactNode
  /** Mensaje de error bajo el control; marca el control como inválido. */
  error?: React.ReactNode
  /** Dato a la derecha de la etiqueta (p. ej. el contador de caracteres). */
  aside?: React.ReactNode
  className?: string
  /** Solo disposición de la etiqueta (p. ej. `lg:sr-only` cuando la columna ya la nombra). */
  labelClassName?: string
  children: React.ReactElement<ControlProps>
}) {
  const generado = React.useId()
  const fieldId = id ?? children.props.id ?? generado
  const hintId = hint ? `${fieldId}-ayuda` : undefined
  const errorId = error ? `${fieldId}-error` : undefined
  const describedBy = [children.props["aria-describedby"], hintId, errorId].filter(Boolean).join(" ") || undefined

  const etiqueta = (
    <Label htmlFor={fieldId} className={labelClassName}>
      {label}
      {required && <><span aria-hidden="true" className="text-destructive"> *</span><span className="sr-only"> (obligatorio)</span></>}
    </Label>
  )

  return (
    <div className={cn("grid min-w-0 content-start gap-2", className)}>
      {aside ? <div className="flex items-center justify-between gap-2">{etiqueta}{aside}</div> : etiqueta}
      {React.cloneElement(children, {
        // Con `id` explícito el control va adentro (SelectTrigger, input de un picker): no se repite el id.
        id: children.props.id ?? (id ? undefined : fieldId),
        "aria-describedby": describedBy,
        ...(error ? { "aria-invalid": true } : {}),
      })}
      {hint && <p id={hintId} className="text-body-sm text-muted-foreground">{hint}</p>}
      {error && <p id={errorId} role="alert" className="text-body-sm text-destructive">{error}</p>}
    </div>
  )
}
