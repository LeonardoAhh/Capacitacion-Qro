"use client"

import type { ReactNode } from "react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  SECTION_NAV_ACTIVE,
  SECTION_NAV_ICON,
  SECTION_NAV_IDLE,
  SECTION_NAV_ITEM,
  type SectionNavItem,
} from "@/components/ui/section-nav-layout"
import { cn } from "@/lib/utils"

/**
 * Apartados dentro de un modal: lista lateral desde sm y select arriba en el teléfono.
 * Solo el contenido hace scroll; la lista se queda fija.
 */
export function ModalNavLayout<T extends string>({ label, items: itemsSinOrden, value, onValueChange, children }: {
  /** Nombre accesible de la navegación, p. ej. "Apartados de ajustes". */
  label: string
  items: readonly SectionNavItem<T>[]
  value: T
  onValueChange: (value: T) => void
  children: ReactNode
}) {
  // Apartados siempre en orden alfabético (A-Z), como SectionNavLayout.
  const items = [...itemsSinOrden].sort((a, b) => a.label.localeCompare(b.label, "es"))
  const active = items.find(item => item.id === value) ?? items[0]

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[auto_minmax(0,1fr)] bg-card sm:grid-cols-[--spacing(52)_minmax(0,1fr)] sm:grid-rows-1">
      <div className="border-b border-border px-4 py-3 sm:border-b-0 sm:border-r sm:px-3 sm:py-4">
        <Select
          value={value}
          onValueChange={next => {
            const item = items.find(({ id }) => id === next)
            if (item) onValueChange(item.id)
          }}
        >
          <SelectTrigger aria-label={label} className="w-full sm:hidden">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {items.map(item => <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>)}
          </SelectContent>
        </Select>

        <nav aria-label={label} className="hidden sm:block">
          <ul className="space-y-0.5">
            {items.map(({ id, label: itemLabel, icon: Icon }) => {
              const current = id === value
              return (
                <li key={id}>
                  <button
                    type="button"
                    aria-current={current || undefined}
                    onClick={() => onValueChange(id)}
                    className={cn(SECTION_NAV_ITEM, current ? SECTION_NAV_ACTIVE : SECTION_NAV_IDLE)}
                  >
                    <Icon className={cn(SECTION_NAV_ICON, current && "text-primary-text")} aria-hidden="true" />
                    <span className="min-w-0 truncate">{itemLabel}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>
      </div>

      <section aria-label={active.label} className="min-h-0 overflow-y-auto overscroll-contain p-(--card-padding) [scrollbar-gutter:stable]">
        <div key={value} className="step-enter">{children}</div>
      </section>
    </div>
  )
}
