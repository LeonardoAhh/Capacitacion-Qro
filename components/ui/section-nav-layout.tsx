"use client"

import { createContext, useContext, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import type { LucideIcon } from "lucide-react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { useHeaderTrail } from "@/components/ui/header-trail"
import { useBarraSuperior } from "@/lib/hooks/useBarraSuperior"

/**
 * Fila de apartado; también la usan las pestañas verticales de Configuración, Novedades e Ideas.
 * Misma densidad que la barra lateral (components/sidebar-density.ts): 44px en celular, 32px desde md.
 */
export const SECTION_NAV_ITEM = "flex min-h-11 w-full items-center gap-2 rounded-md border border-transparent px-2 text-left text-body-md transition-[background-color,border-color,box-shadow,color] duration-(--motion-fast-duration) focus-inset md:min-h-8"
/** Superficie del apartado activo (.ui-seleccion, la misma de la barra lateral): en la lista lateral
 *  la dibuja un indicador que se desliza. */
export const SECTION_NAV_ACTIVE_SURFACE = "ui-seleccion"
export const SECTION_NAV_ACTIVE_TEXT = "font-medium text-primary-text"
export const SECTION_NAV_ACTIVE = `${SECTION_NAV_ACTIVE_SURFACE} ${SECTION_NAV_ACTIVE_TEXT}`
export const SECTION_NAV_IDLE = "text-muted-foreground hover:bg-row-hover hover:text-foreground"
export const SECTION_NAV_ICON = "size-4 shrink-0"

export interface SectionNavItem<T extends string> {
  id: T
  label: string
  icon: LucideIcon
  /** Pendientes del apartado (p. ej. fotos por clasificar); se oculta en 0. */
  count?: number
}

/**
 * Posición del apartado activo dentro de la lista para el indicador deslizante (como el
 * subrayado de Tabs). La primera posición se coloca sin animar; se vuelve a medir al
 * cambiar de apartado y de tamaño (la lista está oculta bajo lg).
 */
function useActiveRow(list: HTMLUListElement | null, value: string) {
  const [box, setBox] = useState<{ top: number; height: number; animate: boolean } | null>(null)
  const measured = useRef(false)

  useLayoutEffect(() => {
    if (!list) return
    const medir = () => {
      const activa = list.querySelector<HTMLElement>('[aria-current="true"]')
      if (!activa || activa.offsetHeight === 0) return
      setBox({ top: activa.offsetTop, height: activa.offsetHeight, animate: measured.current })
      measured.current = true
    }
    medir()
    const tamano = new ResizeObserver(medir)
    tamano.observe(list)
    return () => tamano.disconnect()
  }, [list, value])

  return box
}

/**
 * Apartados en celular con la barra superior: las mismas filas de la lista lateral, en una fila que se
 * desliza de lado (en vez del Select). La activa se centra al llegar y al cambiar.
 */
function SectionNavFila<T extends string>({ label, items, value, onValueChange }: {
  label: string
  items: readonly SectionNavItem<T>[]
  value: T
  onValueChange: (value: T) => void
}) {
  const navRef = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const nav = navRef.current
    const activa = nav?.querySelector<HTMLElement>('[aria-current="true"]')
    if (nav && activa) nav.scrollTo({ left: activa.offsetLeft - (nav.clientWidth - activa.offsetWidth) / 2 })
  }, [value])

  return (
    // overflow-y-hidden: sin él, el scroll de lado también abre uno vertical.
    <nav ref={navRef} aria-label={label} className="relative flex min-w-0 flex-1 gap-1 overflow-x-auto overflow-y-hidden">
      {items.map(({ id, label: itemLabel, icon: Icon, count }) => {
        const current = id === value
        return (
          <button key={id} type="button" aria-current={current || undefined} onClick={() => onValueChange(id)}
            className={cn(SECTION_NAV_ITEM, "w-auto shrink-0 px-3", current ? SECTION_NAV_ACTIVE : SECTION_NAV_IDLE)}>
            <Icon className={cn(SECTION_NAV_ICON, current && "text-primary-text")} aria-hidden="true" />
            <span className="whitespace-nowrap">{itemLabel}</span>
            {count ? <span className="shrink-0 text-body-sm text-muted-foreground">{count}</span> : null}
          </button>
        )
      })}
    </nav>
  )
}

const SectionNavMobileSlotContext = createContext<HTMLDivElement | null>(null)

/** Coloca una acción compacta (p. ej. botón Filtros en móvil) en la misma fila del select de apartado. */
function SectionNavMobileAction({ children }: { children: ReactNode }) {
  const slot = useContext(SectionNavMobileSlotContext)
  if (!slot) return null
  return createPortal(children, slot)
}

/**
 * Filtros de un apartado: en línea desde md y, en el teléfono, en el renglón del select de
 * apartado (allí FilterBar ya es su botón corto "Filtros").
 */
export function SectionNavFiltros({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="hidden md:contents">{children}</div>
      <SectionNavMobileAction><div className="md:hidden">{children}</div></SectionNavMobileAction>
    </>
  )
}

/**
 * Apartados de una página con navegación interna: lista lateral desde lg y select
 * en pantallas menores. El contenido del apartado activo va como children.
 */
export function SectionNavLayout<T extends string>({
  label,
  items: itemsSinOrden,
  value,
  onValueChange,
  showNav = true,
  fill = false,
  children,
}: {
  /** Nombre accesible de la navegación, p. ej. "Apartados de plantilla". */
  label: string
  items: readonly SectionNavItem<T>[]
  value: T
  onValueChange: (value: T) => void
  /** Con un solo apartado disponible para el rol, se oculta la navegación. */
  showNav?: boolean
  /**
   * Desde lg, el contenido ocupa el alto que queda en la página (con Dashboard fillHeight),
   * p. ej. una vista previa que no debe hacer scroll en el main.
   */
  fill?: boolean
  children: ReactNode
}) {
  const headingId = useId()
  // Apartados siempre en orden alfabético (A-Z), sin importar el orden en que se declaren.
  const items = [...itemsSinOrden].sort((a, b) => a.label.localeCompare(b.label, "es"))
  const active = items.find((item) => item.id === value) ?? items[0]
  // El apartado activo se suma a la ruta del header: "Plantilla / Puestos".
  useHeaderTrail(1, showNav && active ? [{ label: active.label }] : [])
  const [list, setList] = useState<HTMLUListElement | null>(null)
  const [mobileSlot, setMobileSlot] = useState<HTMLDivElement | null>(null)
  const box = useActiveRow(list, value)
  // Con la barra superior (prueba de Desarrollador), una fila deslizable en celular en vez del Select.
  const filaMovil = useBarraSuperior()

  return (
    <SectionNavMobileSlotContext.Provider value={mobileSlot}>
      <div className={cn("grid items-start gap-6 dense:gap-4", showNav && "lg:grid-cols-[13rem_minmax(0,1fr)]", fill && "lg:min-h-0 lg:flex-1 lg:items-stretch")}>
        {showNav && (
          <aside className="min-w-0 lg:sticky lg:top-0">
            <div className="flex items-center gap-2 lg:hidden">
              {filaMovil ? (
                <SectionNavFila label={label} items={items} value={value} onValueChange={onValueChange} />
              ) : (
              <Select
                value={value}
                onValueChange={(next) => {
                  const item = items.find(({ id }) => id === next)
                  if (item) onValueChange(item.id)
                }}
              >
                <SelectTrigger aria-label={label} className="min-w-0 flex-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {items.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.label}{item.count ? <span className="text-muted-foreground"> · {item.count}</span> : null}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              )}
              <div ref={setMobileSlot} className="shrink-0 empty:hidden" />
            </div>
          <nav aria-label={label} className="hidden lg:block">
            <ul ref={setList} className="relative space-y-0.5">
              {box && (
                <li aria-hidden="true"
                  className={cn("pointer-events-none absolute inset-x-0 top-0 rounded-md", SECTION_NAV_ACTIVE_SURFACE, box.animate && "section-nav-indicator-animate")}
                  style={{ height: box.height, transform: `translateY(${box.top}px)` }} />
              )}
              {items.map(({ id, label: itemLabel, icon: Icon, count }) => {
                const current = id === value
                return (
                  <li key={id}>
                    <button
                      type="button"
                      aria-current={current || undefined}
                      onClick={() => onValueChange(id)}
                      // Hasta medir el indicador, la fila activa pinta su propia superficie.
                      className={cn(SECTION_NAV_ITEM, "relative", current ? cn(SECTION_NAV_ACTIVE_TEXT, !box && SECTION_NAV_ACTIVE_SURFACE) : SECTION_NAV_IDLE)}
                    >
                      <Icon className={cn(SECTION_NAV_ICON, current && "text-primary-text")} aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate">{itemLabel}</span>
                      {count ? <span className="shrink-0 text-body-sm text-muted-foreground">{count}</span> : null}
                    </button>
                  </li>
                )
              })}
            </ul>
          </nav>
        </aside>
      )}

      <section aria-labelledby={headingId} className={cn("min-w-0", fill && "lg:flex lg:min-h-0 lg:flex-col")}>
        <h2 id={headingId} className="sr-only">{active.label}</h2>
        <div key={value} className={cn("step-enter", fill && "lg:flex lg:min-h-0 lg:flex-1 lg:flex-col")}>
          {children}
        </div>
      </section>
      </div>
    </SectionNavMobileSlotContext.Provider>
  )
}
