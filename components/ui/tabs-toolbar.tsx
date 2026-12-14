"use client"

import { createContext, useContext, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { cn } from "@/lib/utils"

/**
 * Pestañas con barra de herramientas en la misma línea: a la izquierda la lista
 * de pestañas y a la derecha la búsqueda, filtros y acciones de la pestaña
 * activa. Cada pestaña declara las suyas con <TabsToolbar>; Radix solo monta la
 * pestaña activa, así que solo se ven las de ella.
 *
 *   const [slot, setSlot] = useState<HTMLDivElement | null>(null)
 *   <TabsToolbarProvider value={slot}>
 *     <Tabs>
 *       <TabsBar slotRef={setSlot}><TabsList>…</TabsList></TabsBar>
 *       <TabsContent>… <TabsToolbar>…</TabsToolbar> …</TabsContent>
 */
const SlotContext = createContext<HTMLElement | null>(null)

export const TabsToolbarProvider = SlotContext.Provider

export function TabsBar({ slotRef, children, className }: {
  slotRef: (element: HTMLDivElement | null) => void
  children?: ReactNode
  className?: string
}) {
  return (
    // @container: las acciones de cada pestaña pueden mostrar u ocultar su texto según el ancho
    // de esta barra (p. ej. tablet con la barra lateral abierta).
    // Bajo 36rem de barra (teléfono): las pestañas ocupan todo el ancho, repartido entre ellas, y las
    // acciones bajan a su propio renglón, donde un select crece y los botones quedan a su derecha.
    <div className={cn(
      "@container mb-4 flex flex-wrap items-center gap-x-4 gap-y-3",
      "has-[>:only-child:empty]:hidden max-md:has-[>.hidden+div:empty]:hidden",
      "[&>[role=tablist]]:w-full [&>[role=tablist]>[role=tab]]:flex-1 @xl:[&>[role=tablist]]:w-auto @xl:[&>[role=tablist]>[role=tab]]:flex-none",
      className,
    )}>
      {children}
      {/* Desde 36rem: junto a las pestañas si cabe su ancho mínimo (búsqueda encogida y acciones); si
          no, baja completa a su propia línea, sin partir sus piezas en dos filas. */}
      <div ref={slotRef} className="flex min-w-0 grow basis-[min-content] flex-wrap items-center justify-end gap-2 empty:hidden [&>[role=combobox]]:min-w-0 [&>[role=combobox]]:flex-1 @xl:flex-nowrap @xl:[&>[role=combobox]]:flex-none" />
    </div>
  )
}

export function TabsToolbar({ children }: { children: ReactNode }) {
  const slot = useContext(SlotContext)
  return slot ? createPortal(children, slot) : null
}
