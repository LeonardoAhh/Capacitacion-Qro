"use client"

import * as React from "react"
import { createPortal } from "react-dom"
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/**
 * Acciones rápidas: un botón redondo que abre de tres a seis acciones como filas-tarjeta, una tras
 * otra, mientras el resto de la pantalla se desenfoca. El desenfoque deja un hueco sobre el botón
 * para que siga nítido; pulsarlo de nuevo cierra. Por debajo es un menú de Radix: flechas para
 * moverse, Enter elige y Escape cierra y regresa el foco al botón.
 *
 * Para listas largas, casillas o submenús usa DropdownMenu.
 */

interface Hueco { x: number; y: number; r: number }

const TapMenuContext = React.createContext<{
  open: boolean
  triggerRef: React.RefObject<HTMLButtonElement | null>
} | null>(null)

function useTapMenu() {
  const context = React.useContext(TapMenuContext)
  if (!context) throw new Error("TapMenu.* debe ir dentro de <TapMenu>")
  return context
}

function TapMenuRoot({ children, open: openProp, defaultOpen, onOpenChange }: {
  children: React.ReactNode
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const [openState, setOpenState] = React.useState(defaultOpen ?? false)
  const open = openProp ?? openState
  const triggerRef = React.useRef<HTMLButtonElement>(null)
  const setOpen = (next: boolean) => {
    if (openProp === undefined) setOpenState(next)
    onOpenChange?.(next)
  }
  return (
    <TapMenuContext.Provider value={{ open, triggerRef }}>
      <DropdownMenuPrimitive.Root open={open} onOpenChange={setOpen}>{children}</DropdownMenuPrimitive.Root>
    </TapMenuContext.Provider>
  )
}

/** El botón: transparente como los demás íconos del header; su + gira a × mientras el menú está abierto. Dale un `aria-label`. */
const TapMenuTrigger = React.forwardRef<HTMLButtonElement, React.ComponentPropsWithoutRef<typeof Button>>(
  ({ className, children, ...props }, ref) => {
    const { triggerRef } = useTapMenu()
    return (
      <DropdownMenuPrimitive.Trigger asChild>
        <Button
          ref={node => {
            triggerRef.current = node
            if (typeof ref === "function") ref(node)
            else if (ref) ref.current = node
          }}
          variant="ghost"
          size="icon"
          className={cn("group/tap-menu shrink-0 text-muted-foreground data-[state=open]:bg-accent data-[state=open]:text-foreground", className)}
          {...props}
        >
          {children ?? <Plus aria-hidden="true" className="transition-transform duration-200 ease-(--motion-ease-spring) group-data-[state=open]/tap-menu:rotate-45 motion-reduce:transition-none" />}
        </Button>
      </DropdownMenuPrimitive.Trigger>
    )
  },
)
TapMenuTrigger.displayName = "TapMenu.Trigger"

/** Desenfoque de la pantalla con un hueco redondo sobre el botón, medido al abrir. */
function TapMenuBackdrop() {
  const { open, triggerRef } = useTapMenu()
  const [hueco, setHueco] = React.useState<Hueco | null>(null)
  // Se mide al abrir y al cambiar el tamaño de la ventana; mientras está abierto la página no se desplaza.
  React.useLayoutEffect(() => {
    if (!open) return
    const medir = () => {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (rect) setHueco({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, r: Math.max(rect.width, rect.height) / 2 + 4 })
    }
    medir()
    window.addEventListener("resize", medir)
    return () => window.removeEventListener("resize", medir)
  }, [open, triggerRef])

  const mascara = hueco
    ? `radial-gradient(circle at ${hueco.x}px ${hueco.y}px, transparent ${hueco.r}px, black ${hueco.r + 1}px)`
    : undefined

  return (
    <div
      aria-hidden="true"
      data-state={open ? "open" : "closed"}
      className="tap-menu-backdrop fixed inset-0 z-40 bg-background/40 backdrop-blur-sm"
      style={{ maskImage: mascara, WebkitMaskImage: mascara }}
    />
  )
}

/** Las filas y el desenfoque. Abren debajo del botón y alineadas a su borde derecho. */
const TapMenuContent = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Content> & {
    /** Desenfoca la pantalla detrás. */
    backdrop?: boolean
  }
>(({ className, children, backdrop = true, side = "bottom", align = "end", sideOffset = 10, collisionPadding = 12, ...props }, ref) => {
  const { open } = useTapMenu()
  // Cada fila entra 35 ms después de la anterior; la más cercana al botón, primero.
  let index = 0
  const filas = React.Children.map(children, child => {
    if (!React.isValidElement<{ style?: React.CSSProperties }>(child) || child.type !== TapMenuItem) return child
    const style = { ...child.props.style, "--tap-menu-index": index++ } as React.CSSProperties
    return React.cloneElement(child, { style })
  })

  return (
    <>
      {/* Portal propio: el de Radix solo admite un hijo. */}
      {open && backdrop && createPortal(<TapMenuBackdrop />, document.body)}
      <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        ref={ref}
        side={side}
        align={align}
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        className={cn("tap-menu-content z-50 flex w-max min-w-48 max-w-72 flex-col gap-1.5 outline-none", className)}
        {...props}
      >
        {filas}
      </DropdownMenuPrimitive.Content>
      </DropdownMenuPrimitive.Portal>
    </>
  )
})
TapMenuContent.displayName = "TapMenu.Content"

/** Rótulo pequeño sobre las filas. */
function TapMenuHeading({ className, ...props }: React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Label>) {
  return <DropdownMenuPrimitive.Label className={cn("px-1 text-eyebrow uppercase text-muted-foreground", className)} {...props} />
}

/** Una acción como fila-tarjeta: ícono, nombre, línea opcional y atajo al final. Al elegirla, el menú se cierra. */
const TapMenuItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Item>,
  Omit<React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Item>, "children"> & {
    icon?: React.ReactNode
    children: React.ReactNode
    /** Línea bajo el nombre. */
    description?: React.ReactNode
    /** Tecla o combinación al final de la fila: "⌘N". */
    shortcut?: React.ReactNode
  }
>(({ className, icon, children, description, shortcut, ...props }, ref) => (
  <DropdownMenuPrimitive.Item
    ref={ref}
    className={cn(
      "tap-menu-item group/tap-item flex min-h-10 cursor-pointer select-none items-center gap-2.5 rounded-lg border bg-card px-3 py-1.5 text-left text-card-foreground shadow-(--floating-shadow) outline-none",
      "transition-[box-shadow,transform,border-color] duration-150 focus:-translate-y-px focus:border-foreground/20 focus:shadow-(--floating-shadow-hover) motion-reduce:transition-none motion-reduce:focus:translate-y-0",
      "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
      className,
    )}
    {...props}
  >
    {icon && (
      <span aria-hidden="true" className="flex size-4 shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-4">
        {icon}
      </span>
    )}
    <span className="min-w-0 flex-1">
      <span className="block truncate text-body-sm font-medium text-foreground">{children}</span>
      {description && <span className="block truncate text-body-sm text-muted-foreground">{description}</span>}
    </span>
    {shortcut && (
      <kbd className="shrink-0 rounded border bg-muted px-1.5 py-0.5 font-sans text-body-sm tabular-nums text-muted-foreground">{shortcut}</kbd>
    )}
  </DropdownMenuPrimitive.Item>
))
TapMenuItem.displayName = "TapMenu.Item"

export const TapMenu = Object.assign(TapMenuRoot, {
  Trigger: TapMenuTrigger,
  Content: TapMenuContent,
  Heading: TapMenuHeading,
  Item: TapMenuItem,
})

export { TapMenuTrigger, TapMenuContent, TapMenuHeading, TapMenuItem }
