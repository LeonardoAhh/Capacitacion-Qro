"use client"

import * as React from "react"
import { ChevronDown } from "lucide-react"

import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { selectTriggerClasses, type SelectTriggerSize, type SelectTriggerVariant } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { Spinner } from "@/components/ui/spinner"
import { Pista } from "@/components/ui/tooltip"

export interface MultiSelectProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "value" | "onChange"> {
  value: string[]
  onValueChange: (value: string[]) => void
  options: readonly string[]
  placeholder?: string
  emptyLabel?: string
  variant?: SelectTriggerVariant
  size?: SelectTriggerSize
  /** Mientras llegan las opciones: no se abre y muestra el Spinner en lugar de la flecha, como Select. */
  loading?: boolean
}

/**
 * Selección de varias opciones con el mismo trigger que Select (`variant` y `size` compartidos).
 * El menú queda abierto al marcar, conserva el orden de `options` y muestra la primera elección
 * con contador `+N` cuando hay varias, conservando la lista completa en `title`.
 */
const MultiSelect = React.forwardRef<HTMLButtonElement, MultiSelectProps>(
  (
    {
      value,
      onValueChange,
      options,
      placeholder = "Seleccionar",
      emptyLabel = "Sin opciones",
      variant = "default",
      size = "default",
      disabled,
      loading = false,
      className,
      title,
      ...props
    },
    ref,
  ) => {
    const selected = options.filter(option => value.includes(option))
    const toggle = (option: string, checked: boolean) => {
      const next = checked ? [...value, option] : value.filter(item => item !== option)
      onValueChange(options.filter(item => next.includes(item)))
    }
    const triggerTitle = title ?? (selected.length > 1 ? selected.join(", ") : undefined)

    return (
      <DropdownMenu modal={false}>
        <Pista texto={triggerTitle}><DropdownMenuTrigger
          ref={ref}
          type="button"
          data-placeholder={selected.length === 0 ? "" : undefined}
          className={cn(selectTriggerClasses(variant, size), loading && "disabled:cursor-progress disabled:opacity-100", className)}
          {...props}
          disabled={disabled || loading}
          aria-busy={loading || props["aria-busy"] || undefined}
        >
          <span className="min-w-0 flex-1 truncate text-left">
            {selected.length ? selected[0] : placeholder}
          </span>
          {selected.length > 1 && (
            <>
              <span
                aria-hidden="true"
                className="shrink-0 rounded-sm border border-border bg-secondary px-1.5 py-0.5 text-body-sm font-medium leading-none tabular-nums text-foreground"
              >
                +{selected.length - 1}
              </span>
              <span className="sr-only">{`, ${selected.slice(1).join(", ")}`}</span>
            </>
          )}
          {loading
            ? <Spinner label="Cargando opciones" className="text-muted-foreground" />
            : <ChevronDown
                className="size-4 shrink-0 text-muted-foreground transition-transform duration-(--motion-fast-duration) motion-reduce:transition-none group-data-[state=open]:rotate-180"
                aria-hidden="true"
              />}
        </DropdownMenuTrigger></Pista>
        <DropdownMenuContent
          align="start"
          className="max-h-[min(24rem,var(--radix-dropdown-menu-content-available-height))] w-[var(--radix-dropdown-menu-trigger-width)] min-w-[8rem]"
        >
          {options.length === 0 ? (
            <p className="px-2 py-2 text-body-sm text-muted-foreground">{emptyLabel}</p>
          ) : (
            options.map(option => (
              <DropdownMenuCheckboxItem
                key={option}
                checked={value.includes(option)}
                onCheckedChange={checked => toggle(option, checked === true)}
                onSelect={event => event.preventDefault()}
              >
                {option}
              </DropdownMenuCheckboxItem>
            ))
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    )
  },
)
MultiSelect.displayName = "MultiSelect"

export { MultiSelect }
