"use client"

import React from "react"
import { cn } from "@/lib/utils"
import { AutoHeight } from "@/components/ui/auto-height"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  type ModalSize,
} from "@/components/ui/dialog"

export interface ModalHeaderProps {
  title: string
  /** Línea chica arriba del título (p. ej. "Novedades · 3 dic"). */
  kicker?: React.ReactNode
  subtitle?: string
  /** Indicador de asistente por pasos junto al botón de cerrar ("Paso X de Y"). */
  step?: { current: number; total: number }
  /** Estado breve junto al botón de cerrar (p. ej. SaveStatus). */
  aside?: React.ReactNode
  onClose?: () => void
}

/**
 * Cuerpo de un modal entre ModalHeader y ModalFooter: ocupa el alto libre, hace scroll por dentro
 * y usa el margen de tarjeta. Su alto sigue al contenido con transición (AutoHeight): al cambiar
 * de vista, agregar filas o mostrar resultados, el modal crece o se encoge en lugar de saltar.
 * Reserva el carril de la barra de scroll (scrollbar-gutter: stable, igual que main): el contenido
 * no se recorre cuando aparece la barra.
 * `className` acomoda el contenido (p. ej. "space-y-4"); `bodyClassName` cambia el contenedor con
 * scroll (p. ej. otro relleno, de al menos 4px por el margen de anillos de foco).
 * `flush`: contenido de borde a borde (una tabla): sin relleno y sin ese margen, que sin relleno
 * desbordaría y sacaría la barra de scroll aunque todo quepa; tampoco reserva el carril de la
 * barra, que dejaría una franja vacía junto a la tabla.
 */
export function ModalBody({ className, bodyClassName, flush = false, children }: {
  className?: string
  bodyClassName?: string
  flush?: boolean
  children: React.ReactNode
}) {
  return (
    <div className={cn("min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain p-(--card-padding) [scrollbar-gutter:stable]", flush && "p-0 [scrollbar-gutter:auto]", bodyClassName)}>
      <AutoHeight className={className} ringMargin={!flush}>{children}</AutoHeight>
    </div>
  )
}

export function ModalHeader({ title, kicker, subtitle, step, aside, onClose }: ModalHeaderProps) {
  return (
    <DialogHeader className="sticky top-0 z-10 mb-0 min-h-(--workspace-header-height) flex-row items-center justify-between gap-4 border-b bg-(--card-surface) px-(--card-padding) py-1 text-left">
      <div className="flex-1 min-w-0">
        {kicker && <p className="text-body-sm text-muted-foreground">{kicker}</p>}
        <h2 className="break-words text-heading-md text-foreground">{title}</h2>
        {subtitle && (
          <p className="sr-only">{subtitle}</p>
        )}
      </div>
      {step && (
        <span className="shrink-0 text-body-sm text-muted-foreground" aria-live="polite">
          Paso {step.current} de {step.total}
        </span>
      )}
      {aside}
      {onClose && (
        <DialogClose asChild>
          <Button type="button" variant="ghost" size="icon-sm" className="shrink-0" aria-label="Cerrar modal">
            <X aria-hidden="true" />
          </Button>
        </DialogClose>
      )}
    </DialogHeader>
  )
}

/** Botón secundario del pie. */
function AccionPie({ action, disabled, className }: { action: ModalSecondaryAction; disabled?: boolean; className?: string }) {
  return (
    <Button type="button" variant={action.variant ?? "outline"} size="sm" onClick={action.onClick}
      disabled={disabled || action.disabled} destructive={action.destructive} className={className}>
      {action.icon}
      {action.label}
    </Button>
  )
}

export interface ModalSecondaryAction {
  icon?: React.ReactNode
  label: string
  onClick: () => void
  disabled?: boolean
  variant?: 'secondary' | 'outline' | 'ghost'
  /** Acción destructiva (Eliminar): texto rojo, sin tinte de fondo. */
  destructive?: boolean
}

export interface ModalFooterProps {
  className?: string
  onCancel?: () => void
  cancelLabel?: string
  cancelDisabled?: boolean
  onConfirm?: () => void
  confirmLabel?: string
  confirmIcon?: React.ReactNode
  confirmDisabled?: boolean
  confirmVariant?: 'primary' | 'destructive'
  saving?: boolean
  secondaryAction?: ModalSecondaryAction
  /** Botones de navegación a la derecha, antes de Cancelar/Confirmar (p. ej. abrir un apartado). */
  actions?: ModalSecondaryAction[]
}

export function ModalFooter({
  className,
  onCancel,
  cancelLabel = "Cancelar",
  cancelDisabled,
  onConfirm,
  confirmLabel = "Guardar",
  confirmIcon,
  confirmDisabled,
  confirmVariant = 'primary',
  saving,
  secondaryAction,
  actions,
}: ModalFooterProps) {
  const confirmButtonVariant = confirmVariant === 'destructive' ? "destructive" : "default"

  return (
    <DialogFooter detached className={cn("mt-auto shrink-0 items-stretch border-t bg-(--card-surface) px-(--card-padding) pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:items-center sm:justify-between sm:gap-3 sm:pb-3", className)}>
      <div className="sm:flex-1">
        {secondaryAction && (
          <AccionPie action={{ ...secondaryAction, variant: secondaryAction.variant ?? "secondary" }} disabled={saving} className="w-full sm:w-auto" />
        )}
      </div>
      <div className="flex items-center gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
        {actions?.map(action => <AccionPie key={action.label} action={action} disabled={saving} />)}
        {onCancel && (
          <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={saving || cancelDisabled}>
            {cancelLabel}
          </Button>
        )}
        {onConfirm && (
          <Button
            type="button"
            variant={confirmButtonVariant}
            size="sm"
            onClick={onConfirm}
            disabled={confirmDisabled}
            loading={saving}
          >
            {confirmIcon}
            {confirmLabel}
          </Button>
        )}
      </div>
    </DialogFooter>
  )
}

export type { ModalSize }

export interface ResponsiveShellProps {
  open: boolean
  onClose: () => void
  children: React.ReactNode
  size?: ModalSize
  contentClassName?: string
  /** @deprecated The shared Dialog primitive controls the responsive presentation. */
  mobileVariant?: 'drawer' | 'dialog'
  title: string
  description?: string
  /** "bottom": hoja que sube desde abajo, centrada, también en tablet y computadora. */
  placement?: "center" | "bottom"
  /** false: un clic fuera no cierra (avance que se perdería); Escape y la ✕ sí. */
  cerrarAlTocarFuera?: boolean
  /** true: bloquea cierre por Escape o clic fuera hasta completar una acción obligatoria. */
  bloqueado?: boolean
}

export function ResponsiveShell({
  open, onClose, children, size, contentClassName, title, description, placement, cerrarAlTocarFuera = true, bloqueado = false,
}: ResponsiveShellProps) {
  const previousFocus = React.useRef<HTMLElement | null>(null)
  const titleRef = React.useRef<HTMLHeadingElement>(null)

  return (
    <Dialog open={open} onOpenChange={nextOpen => { if (!nextOpen && !bloqueado) onClose() }}>
      <DialogContent
        raw
        size={size}
        placement={placement}
        onPointerDownOutside={(!cerrarAlTocarFuera || bloqueado) ? event => event.preventDefault() : undefined}
        onEscapeKeyDown={bloqueado ? event => event.preventDefault() : undefined}
        onOpenAutoFocus={event => {
          previousFocus.current = document.activeElement as HTMLElement | null
          event.preventDefault()
          titleRef.current?.focus()
        }}
        onCloseAutoFocus={event => {
          event.preventDefault()
          previousFocus.current?.focus()
        }}
        className={cn("p-0 gap-0", contentClassName)}
      >
        <DialogTitle ref={titleRef} tabIndex={-1} className="sr-only">{title}</DialogTitle>
        <DialogDescription className="sr-only">{description ?? title}</DialogDescription>
        {children}
      </DialogContent>
    </Dialog>
  )
}
