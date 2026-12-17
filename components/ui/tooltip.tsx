"use client"

import * as React from "react"
import * as TooltipPrimitive from "@radix-ui/react-tooltip"
import { Slot } from "@radix-ui/react-slot"

import { cn } from "@/lib/utils"

/**
 * Un solo proveedor para toda la app (app/layout.tsx): la primera pista espera 300ms y, mientras
 * una sigue abierta o acaba de cerrarse, la del botón vecino aparece de inmediato. No se anida otro.
 */
function TooltipProvider({ children }: { children: React.ReactNode }) {
  return <TooltipPrimitive.Provider delayDuration={300} skipDelayDuration={400}>{children}</TooltipPrimitive.Provider>
}

const Tooltip = TooltipPrimitive.Root

const TooltipTrigger = TooltipPrimitive.Trigger

const TooltipContent = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(({ className, sideOffset = 6, collisionPadding = 8, ...props }, ref) => (
  <TooltipPrimitive.Portal>
    <TooltipPrimitive.Content
      ref={ref}
      sideOffset={sideOffset}
      collisionPadding={collisionPadding}
      className={cn(
        "ui-pop z-(--z-superpuesto) max-w-[min(20rem,calc(100vw-1rem))] overflow-hidden ui-floating-surface rounded-md bg-popover px-2 py-1 text-body-sm text-popover-foreground",
        className
      )}
      {...props}
    />
  </TooltipPrimitive.Portal>
))
TooltipContent.displayName = TooltipPrimitive.Content.displayName

/**
 * Pista corta al pasar el cursor (o al enfocar con teclado), en lugar del `title` del navegador:
 * misma superficie, tipografía y animación en todo el sistema. Envuelve un solo elemento que
 * acepte ref (botón, span, celda…). Reenvía ref y props: puede ir dentro de otro disparador con
 * `asChild` (menú, popover) sin romperlo. Sin `texto`, solo pasa todo al elemento.
 */
const Pista = React.forwardRef<HTMLElement, {
  texto: React.ReactNode
  side?: React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>["side"]
  align?: React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>["align"]
  children: React.ReactElement
} & Omit<React.HTMLAttributes<HTMLElement>, "children">>(({ texto, side = "top", align = "center", children, ...props }, ref) => {
  if (texto === undefined || texto === null || texto === false || texto === "") {
    return <Slot ref={ref} {...props}>{children}</Slot>
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild ref={ref as React.Ref<HTMLButtonElement>} {...props}>{children}</TooltipTrigger>
      <TooltipContent side={side} align={align}>{texto}</TooltipContent>
    </Tooltip>
  )
})
Pista.displayName = "Pista"

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider, Pista }
