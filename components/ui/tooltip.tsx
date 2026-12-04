"use client"

import * as React from "react"
import * as TooltipPrimitive from "@radix-ui/react-tooltip"
import { Slot } from "@radix-ui/react-slot"

import { cn } from "@/lib/utils"

const TooltipProvider = TooltipPrimitive.Provider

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
        "z-50 max-w-[min(20rem,calc(100vw-1rem))] overflow-hidden ui-floating-surface bg-popover px-2 py-1 text-body-sm text-popover-foreground duration-(--motion-menu-duration) motion-reduce:animate-none animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[side=bottom]:slide-in-from-top-1.5 data-[side=left]:slide-in-from-right-1.5 data-[side=right]:slide-in-from-left-1.5 data-[side=top]:slide-in-from-bottom-1.5",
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
    <TooltipProvider delayDuration={400} skipDelayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild ref={ref as React.Ref<HTMLButtonElement>} {...props}>{children}</TooltipTrigger>
        <TooltipContent side={side} align={align}>{texto}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
})
Pista.displayName = "Pista"

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider, Pista }
