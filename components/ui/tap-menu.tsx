"use client"

import * as React from "react"
import { createPortal } from "react-dom"
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Kbd } from "@/components/ui/kbd"
import { cn } from "@/lib/utils"

/**
 * Acciones rápidas: un botón que abre sus acciones como filas-tarjeta, una tras otra, creciendo
 * desde el botón, mientras el resto de la pantalla se atenúa con un desenfoque ligero (con un hueco
 * sobre el botón para que siga nítido; pulsarlo de nuevo cierra). Con varias acciones, se agrupan
 * con TapMenu.Heading. Cada acción puede tener una tecla (`shortcut`): con el menú abierto, esa
 * tecla la elige. Por debajo es un menú de Radix: flechas, Enter y Escape (que regresa el foco).
 *
 * Para listas largas, casillas o submenús usa DropdownMenu.
 */

interface Hueco { x: number; y: number; rx: number; ry: number }

/** Lo que dura la salida de las filas y del fondo (globals.css). */
const SALIDA_MS = 150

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

/** El botón: transparente como los demás íconos del header; su + gira a × mientras el menú está abierto. Dale un `aria-label`; `children` es el texto opcional junto al +. */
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
          <Plus aria-hidden="true" className="transition-transform duration-(--motion-base-duration) ease-(--motion-ease-spring) group-data-[state=open]/tap-menu:rotate-45 motion-reduce:transition-none" />
          {children}
        </Button>
      </DropdownMenuPrimitive.Trigger>
    )
  },
)
TapMenuTrigger.displayName = "TapMenu.Trigger"

/** Desenfoque de la pantalla con un hueco elíptico sobre el botón, medido al abrir. */
function TapMenuBackdrop() {
  const { open, triggerRef } = useTapMenu()
  const [hueco, setHueco] = React.useState<Hueco | null>(null)
  // Se mide al abrir y al cambiar el tamaño de la ventana; mientras está abierto la página no se desplaza.
  React.useLayoutEffect(() => {
    if (!open) return
    const medir = () => {
      const rect = triggerRef.current?.getBoundingClientRect()
      // Elipse que pasa por las esquinas del botón (semiejes × √2), así cubre también al botón con texto.
      if (rect) setHueco({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, rx: rect.width * Math.SQRT1_2 + 2, ry: rect.height * Math.SQRT1_2 + 2 })
    }
    medir()
    window.addEventListener("resize", medir)
    return () => window.removeEventListener("resize", medir)
  }, [open, triggerRef])

  const mascara = hueco
    ? `radial-gradient(${hueco.rx}px ${hueco.ry}px at ${hueco.x}px ${hueco.y}px, transparent 98%, black 100%)`
    : undefined

  return (
    <div
      aria-hidden="true"
      data-state={open ? "open" : "closed"}
      // Desenfoque ligero (2px) y atenuado: se ve casi igual que uno fuerte y abre fluido en equipos modestos.
      className="tap-menu-backdrop fixed inset-0 z-(--z-flotante) bg-background/50 backdrop-blur-xs"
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
>(({ className, children, backdrop = true, side = "bottom", align = "end", sideOffset = 10, collisionPadding = 12, onKeyDown, ...props }, ref) => {
  const { open } = useTapMenu()
  // El fondo sale junto con las filas (150 ms) en lugar de desaparecer de golpe al cerrar.
  const [fondo, setFondo] = React.useState(open)
  if (open && !fondo) setFondo(true)
  React.useEffect(() => {
    if (open || !fondo) return
    const salida = window.setTimeout(() => setFondo(false), SALIDA_MS)
    return () => window.clearTimeout(salida)
  }, [open, fondo])

  // Cada fila (y cada rótulo) entra 35 ms después de la anterior; la más cercana al botón, primero.
  let index = 0
  const filas = React.Children.map(children, child => {
    if (!React.isValidElement<{ style?: React.CSSProperties }>(child) || (child.type !== TapMenuItem && child.type !== TapMenuHeading)) return child
    const style = { ...child.props.style, "--tap-menu-index": index++ } as React.CSSProperties
    return React.cloneElement(child, { style })
  })

  // Con el menú abierto, la tecla de una acción la elige (antes que la búsqueda por letra de Radix).
  const elegirPorTecla = (event: React.KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event)
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) return
    const accion = event.currentTarget.querySelector<HTMLElement>(`[data-tap-shortcut="${CSS.escape(event.key.toLowerCase())}"]`)
    if (!accion || accion.hasAttribute("data-disabled")) return
    event.preventDefault()
    accion.click()
  }

  return (
    <>
      {/* Portal propio: el de Radix solo admite un hijo. */}
      {fondo && backdrop && createPortal(<TapMenuBackdrop />, document.body)}
      <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        ref={ref}
        side={side}
        align={align}
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        className={cn("tap-menu-content z-50 flex w-max min-w-56 max-w-72 flex-col gap-1.5 outline-none", className)}
        onKeyDown={elegirPorTecla}
        {...props}
      >
        {filas}
      </DropdownMenuPrimitive.Content>
      </DropdownMenuPrimitive.Portal>
    </>
  )
})
TapMenuContent.displayName = "TapMenu.Content"

/** Rótulo de un grupo de acciones ("Capturar", "Reportes"). */
function TapMenuHeading({ className, ...props }: React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Label>) {
  return <DropdownMenuPrimitive.Label className={cn("tap-menu-anim px-1 pt-1.5 text-eyebrow uppercase text-muted-foreground first:pt-0", className)} {...props} />
}

/** Una acción como fila-tarjeta: ícono, nombre, línea opcional y atajo al final. Al elegirla, el menú se cierra. */
const TapMenuItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Item>,
  Omit<React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Item>, "children"> & {
    icon?: React.ReactNode
    children: React.ReactNode
    /** Línea bajo el nombre. */
    description?: React.ReactNode
    /** Una tecla (letra o número): con el menú abierto, la elige. Se muestra al final de la fila. */
    shortcut?: string
    /** La última acción usada: un punto discreto antes de la tecla. */
    recent?: boolean
  }
>(({ className, icon, children, description, shortcut, recent = false, ...props }, ref) => (
  <DropdownMenuPrimitive.Item
    ref={ref}
    data-tap-shortcut={shortcut?.toLowerCase()}
    aria-keyshortcuts={shortcut?.toUpperCase()}
    className={cn(
      "tap-menu-item tap-menu-anim group/tap-item flex min-h-10 cursor-pointer select-none items-center gap-2.5 rounded-md border bg-card px-3 py-1.5 text-left text-card-foreground shadow-(--floating-shadow) outline-none",
      "transition-[box-shadow,transform,border-color] duration-(--motion-fast-duration) focus:-translate-y-px focus:border-foreground/20 focus:shadow-(--floating-shadow-hover) motion-reduce:transition-none motion-reduce:focus:translate-y-0",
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
    {recent && <span className="size-1.5 shrink-0 rounded-sm bg-primary"><span className="sr-only">Usada la última vez</span></span>}
    {shortcut && <Kbd className="shrink-0">{shortcut.toUpperCase()}</Kbd>}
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
