"use client"

import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { X } from "lucide-react"

import { cn } from "@/lib/utils"
import { AutoHeight } from "@/components/ui/auto-height"

const Dialog = DialogPrimitive.Root
const DialogTrigger = DialogPrimitive.Trigger
const DialogPortal = DialogPrimitive.Portal
const DialogClose = DialogPrimitive.Close

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-50 bg-[var(--overlay-scrim)]",
      "data-[state=open]:animate-in data-[state=closed]:animate-out",
      "data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 motion-reduce:animate-none",
      className,
    )}
    {...props}
  />
))
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName

/**
 * Ancho desde sm (en móvil siempre es hoja inferior a todo lo ancho):
 * xs 448px confirmaciones y formularios de 1 columna · sm 512px por defecto ·
 * md 672px formularios de 2 columnas · lg 896px tablas o guías ·
 * xl 1024px visor de documentos · 2xl 1152px paneles amplios con navegación lateral.
 */
export type ModalSize = "xs" | "sm" | "md" | "lg" | "xl" | "2xl"

const DIALOG_WIDTHS: Record<ModalSize, string> = {
  xs: "sm:max-w-md",
  sm: "sm:max-w-lg",
  md: "sm:max-w-2xl",
  lg: "sm:max-w-4xl",
  xl: "sm:max-w-5xl",
  "2xl": "sm:max-w-6xl sm:max-h-(--dialog-tall-max-height)",
}

const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
    raw?: boolean; hideClose?: boolean; footer?: React.ReactNode; size?: ModalSize
    /** "bottom": también en tablet y computadora sale de abajo, centrado y pegado al borde inferior. */
    placement?: "center" | "bottom"
  }
>(({ className, children, raw, hideClose, footer, size = "sm", placement = "center", ...props }, ref) => {
  return <DialogPortal>
    <DialogOverlay />
      <DialogPrimitive.Content
        ref={ref}
        className={cn(
          "fixed inset-x-0 bottom-0 top-auto z-50 flex w-full max-w-none translate-x-0 translate-y-0 flex-col overflow-hidden ui-floating-surface rounded-t-xl rounded-b-none",
          "max-h-[85dvh]",
          placement === "bottom"
            ? "sm:inset-x-auto sm:left-1/2 sm:w-[calc(100vw-2rem)] sm:-translate-x-1/2 sm:max-h-(--dialog-max-height)"
            : "sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[calc(100vw-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:max-h-(--dialog-max-height)",
          "data-[state=open]:animate-in data-[state=closed]:animate-out",
          "data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
          "data-[state=closed]:slide-out-to-bottom-4 data-[state=open]:slide-in-from-bottom-4",
          "sm:data-[state=closed]:zoom-out-95 sm:data-[state=open]:zoom-in-95",
          "duration-(--motion-base-duration) motion-reduce:animate-none",
          DIALOG_WIDTHS[size],
          className,
        )}
        {...props}
        data-dialog-layout={raw ? "custom" : "standard"}
        data-dialog-placement={placement}
      >
        {raw ? (
          children
        ) : (
          <>
            {/* Área scrollable; su alto sigue al contenido con transición, como ModalBody. */}
            <div
              className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3 sm:px-6 sm:pt-4", footer ? "pb-4 sm:pb-6" : "safe-bottom-content")}
              style={{ scrollbarGutter: "stable" }}
            >
              <AutoHeight>{children}</AutoHeight>
            </div>

            {footer}

            {/* Botón cerrar */}
            {!hideClose && (
              <DialogPrimitive.Close className="absolute right-2 top-2 z-50 touch-target flex size-(--control-height) items-center justify-center rounded-md bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none">
                <X className="size-4" aria-hidden="true" />
                <span className="sr-only">Cerrar</span>
              </DialogPrimitive.Close>
            )}
          </>
        )}
      </DialogPrimitive.Content>
  </DialogPortal>
})
DialogContent.displayName = DialogPrimitive.Content.displayName

const DialogHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => {
  if (className?.split(/\s+/).includes("sr-only")) {
    return <div {...props} className={className} />
  }
  return <div {...props} className={cn("mb-2 flex flex-col gap-1 border-b pb-2 pr-12 text-left", className)} />
}
DialogHeader.displayName = "DialogHeader"

interface DialogFooterProps extends React.HTMLAttributes<HTMLDivElement> {
  detached?: boolean
}

const DialogFooter = ({
  className,
  detached = false,
  style,
  ...props
}: DialogFooterProps) => (
  <div
    className={cn(
      detached
        ? "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"
        : [
            "mt-auto shrink-0 border-t bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:px-6 sm:pb-3",
            "flex flex-col-reverse items-stretch gap-2 sm:flex-row sm:items-center sm:justify-end",
          ],
      className,
    )}
    style={style}
    {...props}
  />
)
DialogFooter.displayName = "DialogFooter"

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn("break-words text-heading-md text-foreground", className)}
    {...props}
  />
))
DialogTitle.displayName = DialogPrimitive.Title.displayName

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-body-md text-muted-foreground", className)}
    {...props}
  />
))
DialogDescription.displayName = DialogPrimitive.Description.displayName

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
}
