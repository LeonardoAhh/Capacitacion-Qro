"use client"

import * as React from "react"
import * as SelectPrimitive from "@radix-ui/react-select"
import { Check, ChevronDown } from "lucide-react"

import { cn } from "@/lib/utils"
import { Spinner } from "@/components/ui/spinner"

const Select = SelectPrimitive.Root

const SelectGroup = SelectPrimitive.Group

const SelectValue = SelectPrimitive.Value

/**
 * default: selector con el borde de campo (--input, 3:1 como pide WCAG 1.4.11), igual que Input.
 * ghost: sin fondo ni borde hasta interacción, para controles ligeros en filas o encabezados.
 */
const TRIGGER_VARIANTS = {
  default: "w-full border border-input bg-card px-3 hover:bg-accent/60 data-[state=open]:bg-accent/70",
  ghost: "w-auto border border-transparent bg-transparent px-2 hover:bg-accent/60 data-[state=open]:bg-accent/70",
} as const

/**
 * default: 44px, misma altura que Input en formularios.
 * sm: 36px visuales + touch-target de 44px, misma altura que Button size="sm" en barras.
 */
const TRIGGER_SIZES = {
  default: "h-(--control-height) text-body-lg md:text-body-md",
  sm: "relative touch-target h-(--control-height-sm) text-body-md",
} as const

export type SelectTriggerVariant = keyof typeof TRIGGER_VARIANTS
export type SelectTriggerSize = keyof typeof TRIGGER_SIZES

/** Clases del trigger, compartidas con MultiSelect para que ambos controles se vean idénticos. */
function selectTriggerClasses(variant: SelectTriggerVariant = "default", size: SelectTriggerSize = "default") {
  return cn(
    "group flex min-w-0 items-center justify-between gap-2 rounded-md text-foreground transition-colors data-[placeholder]:text-muted-foreground aria-[invalid=true]:border-destructive disabled:cursor-not-allowed disabled:opacity-50",
    TRIGGER_SIZES[size],
    TRIGGER_VARIANTS[variant],
  )
}

const SelectTrigger = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger> & {
    variant?: SelectTriggerVariant
    size?: SelectTriggerSize
    /** Mientras llegan las opciones: no se abre y muestra el Spinner en lugar de la flecha. */
    loading?: boolean
  }
>(({ className, children, variant = "default", size = "default", loading = false, disabled, ...props }, ref) => (
  <SelectPrimitive.Trigger
    ref={ref}
    className={cn(selectTriggerClasses(variant, size), "[&>span]:line-clamp-1 [&>span]:text-left", loading && "disabled:cursor-progress disabled:opacity-100", className)}
    {...props}
    disabled={disabled || loading}
    aria-busy={loading || props["aria-busy"] || undefined}
  >
    {children}
    {loading
      ? <Spinner label="Cargando opciones" className="text-muted-foreground" />
      : <SelectPrimitive.Icon asChild>
          <ChevronDown
            className="size-4 shrink-0 text-muted-foreground transition-transform duration-(--motion-fast-duration) motion-reduce:transition-none group-data-[state=open]:rotate-180"
            aria-hidden="true"
          />
        </SelectPrimitive.Icon>}
  </SelectPrimitive.Trigger>
))
SelectTrigger.displayName = SelectPrimitive.Trigger.displayName

const SelectContent = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Content> & { matchTriggerWidth?: boolean }
>(({ className, children, position = "popper", sideOffset = 6, collisionPadding = 8, matchTriggerWidth = false, ...props }, ref) => (
  <SelectPrimitive.Portal>
    <SelectPrimitive.Content
      ref={ref}
      sideOffset={sideOffset}
      collisionPadding={collisionPadding}
      className={cn(
        "relative z-50 max-h-[min(24rem,var(--radix-select-content-available-height))] min-w-[8rem] max-w-[calc(100vw-1rem)] overflow-hidden ui-floating-surface bg-popover text-body-md text-popover-foreground duration-(--motion-menu-duration) motion-reduce:animate-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-1.5 data-[side=left]:slide-in-from-right-1.5 data-[side=right]:slide-in-from-left-1.5 data-[side=top]:slide-in-from-bottom-1.5",
        matchTriggerWidth && "w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-1rem)]",
        className
      )}
      position={position}
      {...props}
    >
      {/* Sin flechas de desplazamiento: desplazaban la lista solo con pasar el mouse. Se desplaza con la rueda, el dedo o el teclado, con barra delgada visible. */}
      <SelectPrimitive.Viewport
        className={cn(
          "ui-select-viewport scrollbar-thin overscroll-contain p-1",
          position === "popper" &&
            "h-[var(--radix-select-trigger-height)] w-full min-w-[var(--radix-select-trigger-width)]",
          matchTriggerWidth && "min-w-0"
        )}
      >
        {children}
      </SelectPrimitive.Viewport>
    </SelectPrimitive.Content>
  </SelectPrimitive.Portal>
))
SelectContent.displayName = SelectPrimitive.Content.displayName

const SelectLabel = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Label>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Label>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Label
    ref={ref}
    className={cn("px-2 pb-1 pt-2 text-eyebrow uppercase text-muted-foreground", className)}
    {...props}
  />
))
SelectLabel.displayName = SelectPrimitive.Label.displayName

const SelectItem = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Item>
>(({ className, children, ...props }, ref) => (
  <SelectPrimitive.Item
    ref={ref}
    className={cn(
      "relative flex min-h-(--menu-item-height) w-full cursor-pointer select-none items-center rounded-md py-1.5 pl-2 pr-8 outline-none transition-colors focus:bg-accent focus:text-accent-foreground data-[state=checked]:font-medium data-[state=checked]:text-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
      className
    )}
    {...props}
  >
    <span aria-hidden="true" className="pointer-events-none absolute right-2 flex size-4 items-center justify-center">
      <SelectPrimitive.ItemIndicator>
        <Check className="size-4 text-primary-text" aria-hidden="true" />
      </SelectPrimitive.ItemIndicator>
    </span>

    <SelectPrimitive.ItemText className="min-w-0">
      <span className="block max-w-full truncate">{children}</span>
    </SelectPrimitive.ItemText>
  </SelectPrimitive.Item>
))
SelectItem.displayName = SelectPrimitive.Item.displayName

const SelectSeparator = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Separator
    ref={ref}
    className={cn("-mx-1 my-1 h-px bg-border", className)}
    {...props}
  />
))
SelectSeparator.displayName = SelectPrimitive.Separator.displayName

export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectLabel,
  SelectItem,
  SelectSeparator,
  selectTriggerClasses,
}
